use std::fs;
use std::path::{Path, PathBuf};

use async_trait::async_trait;

use crate::db::models::InstanceRecord;
use crate::engines::{connect_host, EngineError, EngineProvider, HealthCheckKind, LaunchSpec};

pub struct RedisStackProvider;

fn find_module_in_lib(lib_dir: &Path, stem: &str) -> Option<PathBuf> {
    for ext in ["so", "dylib"] {
        let candidate = lib_dir.join(format!("{}.{}", stem, ext));
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn quote_redis_conf_value(val: &str) -> String {
    let escaped = val.replace('\\', "\\\\").replace('"', "\\\"");
    format!("\"{}\"", escaped)
}

#[async_trait]
impl EngineProvider for RedisStackProvider {
    fn engine_type(&self) -> &'static str {
        "redis_stack"
    }

    fn default_port(&self) -> u16 {
        6379
    }

    fn default_grpc_port(&self) -> Option<u16> {
        None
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

        let mut conf_lines = vec![
            format!("bind {}", instance.host),
            format!("port {}", instance.port),
            format!("dir {}", quote_redis_conf_value(&data_dir.to_string_lossy())),
            "protected-mode yes".to_string(),
            "daemonize no".to_string(),
            "appendonly yes".to_string(),
            "save 60 1".to_string(),
        ];

        // Locate bundled Redis Stack modules relative to bin/redis-server (../lib/)
        if let Some(lib_dir) = binary_path
            .parent()
            .and_then(|bin| bin.parent())
            .map(|root| root.join("lib"))
        {
            for module_stem in ["redisearch", "rejson"] {
                if let Some(mod_path) = find_module_in_lib(&lib_dir, module_stem) {
                    conf_lines.push(format!(
                        "loadmodule {}",
                        quote_redis_conf_value(&mod_path.to_string_lossy())
                    ));
                }
            }
        }

        if let Some(password) = overrides
            .get("password")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            conf_lines.push(format!("requirepass {}", quote_redis_conf_value(password)));
        }

        if let Some(maxmemory) = overrides
            .get("maxmemory")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            conf_lines.push(format!("maxmemory {}", maxmemory));
        }

        let conf_path = config_dir.join("redis.conf");
        fs::write(&conf_path, format!("{}\n", conf_lines.join("\n")))?;

        let check_host = connect_host(&instance.host).to_string();
        Ok(LaunchSpec {
            program: binary_path.to_path_buf(),
            args: vec![conf_path.to_string_lossy().into_owned()],
            cwd: instance_root.to_path_buf(),
            env: Vec::new(),
            health: HealthCheckKind::TcpConnect {
                host: check_host,
                port: instance.port,
            },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_redis_conf_with_modules_and_overrides() {
        let dir = tempfile::tempdir().expect("temp dir");
        let install_root = dir.path().join("install");
        let bin_dir = install_root.join("bin");
        let lib_dir = install_root.join("lib");
        fs::create_dir_all(&bin_dir).expect("mkdir bin");
        fs::create_dir_all(&lib_dir).expect("mkdir lib");

        let bin_path = bin_dir.join("redis-server");
        fs::write(&bin_path, b"").expect("write fake bin");
        fs::write(lib_dir.join("redisearch.so"), b"").expect("write redisearch");
        fs::write(lib_dir.join("rejson.so"), b"").expect("write rejson");

        let inst_root = dir.path().join("inst");
        let inst = InstanceRecord {
            id: "rs-1".to_string(),
            name: "Local Redis Stack".to_string(),
            description: None,
            color: None,
            group_id: None,
            engine_type: "redis_stack".to_string(),
            engine_version: "7.4.0-v8".to_string(),
            host: "127.0.0.1".to_string(),
            port: 6379,
            grpc_port: None,
            data_dir: inst_root.join("data").to_string_lossy().into_owned(),
            config_json: r#"{"password":"devpass","maxmemory":"256mb"}"#.to_string(),
            auto_start: false,
            idle_timeout_minutes: 0,
            sort_order: 0,
            created_at: 0,
            tag_ids: Vec::new(),
        };

        let spec = RedisStackProvider
            .prepare_instance(&inst, &inst_root, &bin_path)
            .expect("prepare redis stack");
        assert_eq!(spec.args.len(), 1);
        let conf = fs::read_to_string(&spec.args[0]).expect("read redis.conf");
        assert!(conf.contains("bind 127.0.0.1"));
        assert!(conf.contains("port 6379"));
        assert!(conf.contains("redisearch.so"));
        assert!(conf.contains("rejson.so"));
        assert!(conf.contains("requirepass \"devpass\""));
        assert!(conf.contains("maxmemory 256mb"));
    }
}
