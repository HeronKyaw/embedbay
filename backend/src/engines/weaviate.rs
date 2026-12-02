use std::fs;
use std::path::{Path, PathBuf};

use async_trait::async_trait;

use crate::db::models::InstanceRecord;
use crate::engines::{connect_host, EngineError, EngineProvider, HealthCheckKind, LaunchSpec};

pub struct WeaviateProvider;

#[async_trait]
impl EngineProvider for WeaviateProvider {
    fn engine_type(&self) -> &'static str {
        "weaviate"
    }

    fn default_port(&self) -> u16 {
        8080
    }

    fn default_grpc_port(&self) -> Option<u16> {
        Some(50051)
    }

    fn startup_timeout_secs(&self) -> u64 {
        45
    }

    fn prepare_instance(
        &self,
        instance: &InstanceRecord,
        instance_root: &Path,
        binary_path: &Path,
    ) -> Result<LaunchSpec, EngineError> {
        let config_dir = instance_root.join("config");
        let data_dir = PathBuf::from(&instance.data_dir);
        let logs_dir = instance_root.join("logs");

        fs::create_dir_all(&config_dir)?;
        fs::create_dir_all(&data_dir)?;
        fs::create_dir_all(&logs_dir)?;

        let overrides: serde_json::Value =
            serde_json::from_str(&instance.config_json).unwrap_or(serde_json::Value::Null);

        let api_key = overrides
            .get("api_key")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty());

        let grpc_port = instance.grpc_port.unwrap_or(50051);
        let mut env = vec![
            (
                "PERSISTENCE_DATA_PATH".to_string(),
                data_dir.to_string_lossy().into_owned(),
            ),
            ("DEFAULT_VECTORIZER_MODULE".to_string(), "none".to_string()),
            ("CLUSTER_HOSTNAME".to_string(), "node1".to_string()),
            ("DISABLE_TELEMETRY".to_string(), "true".to_string()),
            ("GRPC_PORT".to_string(), grpc_port.to_string()),
        ];

        if let Some(key) = api_key {
            env.push((
                "AUTHENTICATION_ANONYMOUS_ACCESS_ENABLED".to_string(),
                "false".to_string(),
            ));
            env.push((
                "AUTHENTICATION_APIKEY_ENABLED".to_string(),
                "true".to_string(),
            ));
            env.push((
                "AUTHENTICATION_APIKEY_ALLOWED_KEYS".to_string(),
                key.to_string(),
            ));
            env.push((
                "AUTHENTICATION_APIKEY_USERS".to_string(),
                "embedbay".to_string(),
            ));
        } else {
            env.push((
                "AUTHENTICATION_ANONYMOUS_ACCESS_ENABLED".to_string(),
                "true".to_string(),
            ));
        }

        if let Some(limit) = overrides
            .get("query_defaults_limit")
            .and_then(|v| v.as_u64())
        {
            env.push(("QUERY_DEFAULTS_LIMIT".to_string(), limit.to_string()));
        }

        let args = vec![
            "--host".to_string(),
            instance.host.clone(),
            "--port".to_string(),
            instance.port.to_string(),
            "--scheme".to_string(),
            "http".to_string(),
        ];

        let check_host = connect_host(&instance.host);
        Ok(LaunchSpec {
            program: binary_path.to_path_buf(),
            args,
            cwd: instance_root.to_path_buf(),
            env,
            health: HealthCheckKind::HttpGet {
                url: format!("http://{}:{}/v1/.well-known/ready", check_host, instance.port),
                fallback_url: Some(format!(
                    "http://{}:{}/v1/.well-known/live",
                    check_host, instance.port
                )),
            },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_instance(config_json: &str, data_dir: String) -> InstanceRecord {
        InstanceRecord {
            id: "wv-1".to_string(),
            name: "Local Weaviate".to_string(),
            description: None,
            color: None,
            group_id: None,
            engine_type: "weaviate".to_string(),
            engine_version: "1.41.0".to_string(),
            host: "127.0.0.1".to_string(),
            port: 8080,
            grpc_port: Some(50051),
            data_dir,
            config_json: config_json.to_string(),
            auto_start: false,
            idle_timeout_minutes: 0,
            sort_order: 0,
            created_at: 0,
            tag_ids: Vec::new(),
        }
    }

    #[test]
    fn generates_weaviate_launch_spec_anonymous_and_api_key() {
        let dir = tempfile::tempdir().expect("temp dir");
        let data_dir = dir.path().join("data").to_string_lossy().into_owned();
        let inst = sample_instance("{}", data_dir.clone());

        let spec = WeaviateProvider
            .prepare_instance(&inst, dir.path(), Path::new("/opt/bin/weaviate"))
            .expect("prepare weaviate");
        assert_eq!(
            spec.args,
            vec!["--host", "127.0.0.1", "--port", "8080", "--scheme", "http"]
        );
        assert!(spec
            .env
            .iter()
            .any(|(k, v)| k == "PERSISTENCE_DATA_PATH" && v == &data_dir));
        assert!(spec
            .env
            .iter()
            .any(|(k, v)| k == "AUTHENTICATION_ANONYMOUS_ACCESS_ENABLED" && v == "true"));
        assert!(spec
            .env
            .iter()
            .any(|(k, v)| k == "GRPC_PORT" && v == "50051"));

        let auth_inst = sample_instance(r#"{"api_key":"secret-key","query_defaults_limit":50}"#, data_dir);
        let auth_spec = WeaviateProvider
            .prepare_instance(&auth_inst, dir.path(), Path::new("/opt/bin/weaviate"))
            .expect("prepare auth weaviate");
        assert!(auth_spec
            .env
            .iter()
            .any(|(k, v)| k == "AUTHENTICATION_ANONYMOUS_ACCESS_ENABLED" && v == "false"));
        assert!(auth_spec
            .env
            .iter()
            .any(|(k, v)| k == "AUTHENTICATION_APIKEY_ALLOWED_KEYS" && v == "secret-key"));
        assert!(auth_spec
            .env
            .iter()
            .any(|(k, v)| k == "QUERY_DEFAULTS_LIMIT" && v == "50"));
    }
}
