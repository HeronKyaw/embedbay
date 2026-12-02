use std::fs;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

use rusqlite::{Connection, OpenFlags};
use serde::Serialize;

use crate::db::{Database, DbError};
use crate::platform::secrets;

pub const LEGACY_APP_IDENTIFIER: &str = "com.embedbay.app";

#[derive(Debug, Clone, Serialize)]
pub struct LegacyMigrationStatus {
    pub pending: bool,
    pub legacy_dir: String,
    pub target_dir: String,
    pub instance_count: i64,
    pub engine_count: i64,
    pub remote_connection_count: i64,
    pub embedding_profile_count: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct MigrationProgressEvent {
    pub step: u8,
    pub total_steps: u8,
    pub label: String,
    pub detail: String,
    pub status: String, // "running" | "done" | "error"
}

#[derive(Debug, Clone, Serialize)]
pub struct MigrationReport {
    pub moved_entries: Vec<String>,
    pub rewritten_engines: usize,
    pub rewritten_instances: usize,
    pub migrated_secrets: usize,
    pub autostart_migrated: bool,
    pub legacy_dir_removed: bool,
}

pub fn legacy_data_dir_for(target_dir: &Path) -> Option<PathBuf> {
    target_dir.parent().map(|p| p.join(LEGACY_APP_IDENTIFIER))
}

/// Checks whether a legacy EmbedBay data directory (`com.embedbay.app/app.db`) exists
/// while the new Emvect database (`com.emvect.app/app.db`) does not yet exist.
/// Reads summary counts from legacy `app.db` in read-only mode without modifying disk.
pub fn detect_legacy_migration(target_dir: &Path) -> LegacyMigrationStatus {
    let legacy_dir = legacy_data_dir_for(target_dir).unwrap_or_default();
    let legacy_db = legacy_dir.join("app.db");
    let target_db = target_dir.join("app.db");

    if legacy_dir.as_os_str().is_empty() || !legacy_db.is_file() || target_db.is_file() {
        return LegacyMigrationStatus {
            pending: false,
            legacy_dir: legacy_dir.to_string_lossy().into_owned(),
            target_dir: target_dir.to_string_lossy().into_owned(),
            instance_count: 0,
            engine_count: 0,
            remote_connection_count: 0,
            embedding_profile_count: 0,
        };
    }

    let (instance_count, engine_count, remote_connection_count, embedding_profile_count) =
        inspect_legacy_counts(&legacy_db).unwrap_or((0, 0, 0, 0));

    LegacyMigrationStatus {
        pending: true,
        legacy_dir: legacy_dir.to_string_lossy().into_owned(),
        target_dir: target_dir.to_string_lossy().into_owned(),
        instance_count,
        engine_count,
        remote_connection_count,
        embedding_profile_count,
    }
}

fn inspect_legacy_counts(legacy_db: &Path) -> Result<(i64, i64, i64, i64), rusqlite::Error> {
    let conn = Connection::open_with_flags(
        legacy_db,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )?;
    let query_count = |table: &str| -> i64 {
        conn.query_row(&format!("SELECT COUNT(*) FROM {}", table), [], |r| r.get(0))
            .unwrap_or(0)
    };
    Ok((
        query_count("instances"),
        query_count("installed_engines"),
        query_count("remote_connections"),
        query_count("embedding_profiles"),
    ))
}

/// Moves core EmbedBay data entries (`app.db*`, `bin`, `instances`, `manifests`) from
/// `legacy_dir` into `target_dir`, leaving WebView2's active `EBWebView` folder untouched.
pub fn move_legacy_entries(legacy_dir: &Path, target_dir: &Path) -> Result<Vec<String>, String> {
    fs::create_dir_all(target_dir).map_err(|e| {
        format!(
            "Failed to create target data directory {}: {}",
            target_dir.display(),
            e
        )
    })?;

    const ENTRIES: &[&str] = &[
        "app.db",
        "app.db-wal",
        "app.db-shm",
        "bin",
        "instances",
        "manifests",
    ];

    let mut moved = Vec::new();
    for name in ENTRIES {
        let src = legacy_dir.join(name);
        if !src.exists() {
            continue;
        }
        let dst = target_dir.join(name);
        if dst.exists() {
            // If an empty placeholder directory was pre-created, remove it before moving.
            if dst.is_dir() && is_dir_empty(&dst) {
                let _ = fs::remove_dir(&dst);
            } else {
                continue;
            }
        }
        move_entry_with_retry(&src, &dst)?;
        moved.push((*name).to_string());
    }

    if !target_dir.join("app.db").is_file() {
        return Err(format!(
            "Migration did not find app.db at {} after moving files.",
            target_dir.join("app.db").display()
        ));
    }

    Ok(moved)
}

fn is_dir_empty(dir: &Path) -> bool {
    fs::read_dir(dir)
        .map(|mut it| it.next().is_none())
        .unwrap_or(false)
}

fn move_entry_with_retry(src: &Path, dst: &Path) -> Result<(), String> {
    let mut last_err = None;
    for attempt in 0..4 {
        match fs::rename(src, dst) {
            Ok(()) => return Ok(()),
            Err(e) => {
                last_err = Some(e);
                if attempt < 3 {
                    thread::sleep(Duration::from_millis(250));
                }
            }
        }
    }

    // Fallback: recursive copy (never deleting source if copy fails) for cross-volume
    // or transient rename restrictions.
    if src.is_dir() {
        copy_dir_recursive(src, dst).map_err(|e| {
            format!(
                "Failed to move {} to {} (rename error: {:?}; copy error: {})",
                src.display(),
                dst.display(),
                last_err,
                e
            )
        })?;
        let _ = fs::remove_dir_all(src);
        Ok(())
    } else {
        fs::copy(src, dst).map_err(|e| {
            format!(
                "Failed to move {} to {} (rename error: {:?}; copy error: {})",
                src.display(),
                dst.display(),
                last_err,
                e
            )
        })?;
        let _ = fs::remove_file(src);
        Ok(())
    }
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> std::io::Result<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        let dst_path = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_recursive(&entry.path(), &dst_path)?;
        } else {
            fs::copy(entry.path(), dst_path)?;
        }
    }
    Ok(())
}

/// Rewrites `legacy_dir` path prefixes in `installed_engines.binary_path` and `instances.data_dir`
/// to `target_dir`, preserves legacy DB/namespace/cluster names in `config_json` for migrated
/// MariaDB / SurrealDB / Elasticsearch / OpenSearch instances, renames LanceDB
/// `_embedbay_schema.json` files to `_emvect_schema.json`, and marks migration complete.
pub fn rewrite_legacy_paths_in_db(
    db: &Database,
    legacy_dir: &Path,
    target_dir: &Path,
) -> Result<(usize, usize), DbError> {
    let mut rewritten_engines = 0usize;
    let mut rewritten_instances = 0usize;

    let engines = db.list_installed_engines()?;
    for mut engine in engines {
        if let Some(updated) = replace_path_prefix(&engine.binary_path, legacy_dir, target_dir) {
            engine.binary_path = updated;
            db.upsert_installed_engine(&engine)?;
            rewritten_engines += 1;
        }
    }

    let instances = db.list_instances()?;
    for inst in instances {
        let new_data_dir = replace_path_prefix(&inst.data_dir, legacy_dir, target_dir);
        let new_config_json = preserve_legacy_engine_config(&inst.engine_type, &inst.id, &inst.config_json);

        // Migrate LanceDB table metadata files on disk if present.
        if inst.engine_type == "lancedb" {
            let effective_dir = new_data_dir.as_deref().unwrap_or(&inst.data_dir);
            migrate_lancedb_schema_files(Path::new(effective_dir));
        }

        if new_data_dir.is_some() || new_config_json.is_some() {
            db.update_instance_migration_fields(
                &inst.id,
                new_data_dir.as_deref().unwrap_or(&inst.data_dir),
                new_config_json.as_deref().unwrap_or(&inst.config_json),
            )?;
            rewritten_instances += 1;
        }
    }

    db.set_app_setting("migrated_from_embedbay", "1")?;
    Ok((rewritten_engines, rewritten_instances))
}

fn preserve_legacy_engine_config(
    engine_type: &str,
    instance_id: &str,
    config_json: &str,
) -> Option<String> {
    let mut obj = serde_json::from_str::<serde_json::Map<String, serde_json::Value>>(config_json)
        .unwrap_or_default();
    let mut changed = false;

    match engine_type {
        "mariadb" => {
            if !obj.contains_key("database") {
                obj.insert(
                    "database".to_string(),
                    serde_json::Value::String("embedbay".to_string()),
                );
                changed = true;
            }
        }
        "surrealdb" => {
            if !obj.contains_key("namespace") {
                obj.insert(
                    "namespace".to_string(),
                    serde_json::Value::String("embedbay".to_string()),
                );
                changed = true;
            }
        }
        "elasticsearch" => {
            if !obj.contains_key("cluster_name") {
                obj.insert(
                    "cluster_name".to_string(),
                    serde_json::Value::String(format!("embedbay-{}", instance_id)),
                );
                changed = true;
            }
        }
        "opensearch" => {
            if !obj.contains_key("cluster_name") {
                obj.insert(
                    "cluster_name".to_string(),
                    serde_json::Value::String(format!("embedbay-os-{}", instance_id)),
                );
                changed = true;
            }
        }
        _ => {}
    }

    if changed {
        serde_json::to_string(&serde_json::Value::Object(obj)).ok()
    } else {
        None
    }
}

fn migrate_lancedb_schema_files(data_dir: &Path) {
    let Ok(entries) = fs::read_dir(data_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            let legacy_schema = path.join("_embedbay_schema.json");
            let new_schema = path.join("_emvect_schema.json");
            if legacy_schema.is_file() && !new_schema.is_file() {
                let _ = fs::rename(&legacy_schema, &new_schema);
            }
        }
    }
}

/// Replaces `legacy_dir` prefix with `target_dir` in a stored path string,
/// handling both `\` and `/` separators and case-insensitivity on Windows.
pub fn replace_path_prefix(raw_path: &str, legacy_dir: &Path, target_dir: &Path) -> Option<String> {
    let norm_raw = normalize_slashes(raw_path);
    let norm_legacy = normalize_slashes(&legacy_dir.to_string_lossy());
    let norm_legacy_trimmed = norm_legacy.trim_end_matches('/');

    #[cfg(target_os = "windows")]
    let matches_prefix = {
        let lower_raw = norm_raw.to_ascii_lowercase();
        let lower_legacy = norm_legacy_trimmed.to_ascii_lowercase();
        lower_raw == lower_legacy || lower_raw.starts_with(&format!("{}/", lower_legacy))
    };

    #[cfg(not(target_os = "windows"))]
    let matches_prefix = {
        norm_raw == norm_legacy_trimmed
            || norm_raw.starts_with(&format!("{}/", norm_legacy_trimmed))
    };

    if !matches_prefix {
        return None;
    }

    let suffix = &norm_raw[norm_legacy_trimmed.len()..];
    let suffix_rel = suffix.trim_start_matches('/');
    let rebuilt = if suffix_rel.is_empty() {
        target_dir.to_path_buf()
    } else {
        let mut p = target_dir.to_path_buf();
        for segment in suffix_rel.split('/') {
            if !segment.is_empty() {
                p.push(segment);
            }
        }
        p
    };
    Some(rebuilt.to_string_lossy().into_owned())
}

fn normalize_slashes(s: &str) -> String {
    s.replace('\\', "/")
}

/// Migrates all `secret_ref` entries referenced in `remote_connections` and `embedding_profiles`
/// from the legacy `com.embedbay.app` keyring service to `com.emvect.app`.
pub fn migrate_legacy_secrets(db: &Database) -> usize {
    let mut migrated = 0usize;

    if let Ok(conns) = db.list_remote_connections() {
        for conn in conns {
            if let Some(ref_key) = conn.secret_ref {
                if secrets::migrate_secret_from_legacy(&ref_key).unwrap_or(false) {
                    migrated += 1;
                }
            }
        }
    }

    if let Ok(profiles) = db.list_embedding_profiles() {
        for profile in profiles {
            if let Some(ref_key) = profile.secret_ref {
                if secrets::migrate_secret_from_legacy(&ref_key).unwrap_or(false) {
                    migrated += 1;
                }
            }
        }
    }

    migrated
}

/// Removes the leftover legacy `com.embedbay.app` directory (including stale `EBWebView` cache)
/// after migration has fully succeeded.
pub fn cleanup_legacy_dir(legacy_dir: &Path) -> bool {
    if !legacy_dir.exists() {
        return true;
    }
    fs::remove_dir_all(legacy_dir).is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::models::{CreateInstancePayload, InstalledEngine};
    use tempfile::TempDir;

    #[test]
    fn detects_and_migrates_legacy_data_dir_and_rewrites_paths() {
        let root = TempDir::new().expect("tempdir");
        let legacy_dir = root.path().join("com.embedbay.app");
        let target_dir = root.path().join("com.emvect.app");

        // Seed a legacy EmbedBay database + files
        let legacy_db = Database::init(legacy_dir.clone()).expect("init legacy db");
        let engine_bin = legacy_dir.join("bin").join("qdrant").join("1.20.2").join("qdrant.exe");
        fs::create_dir_all(engine_bin.parent().unwrap()).unwrap();
        fs::write(&engine_bin, b"fake-binary").unwrap();

        legacy_db
            .upsert_installed_engine(&InstalledEngine {
                id: "qdrant-1.20.2".to_string(),
                engine_type: "qdrant".to_string(),
                version: "1.20.2".to_string(),
                target_triple: "x86_64-pc-windows-msvc".to_string(),
                binary_path: engine_bin.to_string_lossy().into_owned(),
                sha256: "abc".to_string(),
                installed_at: 1000,
                last_used_at: None,
            })
            .unwrap();

        let inst = legacy_db
            .create_instance(CreateInstancePayload {
                name: "Local Qdrant".to_string(),
                description: None,
                color: None,
                group_id: None,
                engine_type: "qdrant".to_string(),
                engine_version: "1.20.2".to_string(),
                host: Some("127.0.0.1".to_string()),
                port: 6333,
                grpc_port: Some(6334),
                data_dir: None,
                config_json: None,
                auto_start: Some(false),
                idle_timeout_minutes: None,
                tag_ids: None,
            })
            .unwrap();

        let custom_dir = root.path().join("custom_vectors");
        fs::create_dir_all(&custom_dir).unwrap();
        let custom_inst = legacy_db
            .create_instance(CreateInstancePayload {
                name: "Custom MariaDB".to_string(),
                description: None,
                color: None,
                group_id: None,
                engine_type: "mariadb".to_string(),
                engine_version: "11.8.0".to_string(),
                host: Some("127.0.0.1".to_string()),
                port: 3306,
                grpc_port: None,
                data_dir: Some(custom_dir.to_string_lossy().into_owned()),
                config_json: None,
                auto_start: Some(false),
                idle_timeout_minutes: None,
                tag_ids: None,
            })
            .unwrap();

        // Drop legacy DB connection so Windows releases file lock before move
        drop(legacy_db);

        // 1. Detection should find pending migration with accurate counts
        let status = detect_legacy_migration(&target_dir);
        assert!(status.pending);
        assert_eq!(status.instance_count, 2);
        assert_eq!(status.engine_count, 1);

        // 2. Deferred DB should not create target app.db on disk
        let deferred = Database::init_deferred(target_dir.clone()).expect("deferred db");
        assert!(!target_dir.join("app.db").exists());

        // 3. Move files and reload DB
        let moved = move_legacy_entries(&legacy_dir, &target_dir).expect("move entries");
        assert!(moved.contains(&"app.db".to_string()));
        assert!(moved.contains(&"bin".to_string()));

        deferred.reload_from_disk().expect("reload from disk");
        let (rewritten_engines, rewritten_instances) =
            rewrite_legacy_paths_in_db(&deferred, &legacy_dir, &target_dir)
                .expect("rewrite paths");
        assert_eq!(rewritten_engines, 1);
        assert_eq!(rewritten_instances, 2); // qdrant data_dir + mariadb legacy config_json

        // Verify engine binary path points inside com.emvect.app
        let engines = deferred.list_installed_engines().unwrap();
        assert!(engines[0].binary_path.contains("com.emvect.app"));
        assert!(!engines[0].binary_path.contains("com.embedbay.app"));

        // Verify qdrant data_dir moved, while custom_dir stayed intact and mariadb kept legacy db name
        let qdrant_after = deferred.get_instance(&inst.id).unwrap().expect("qdrant");
        assert!(qdrant_after.data_dir.contains("com.emvect.app"));

        let maria_after = deferred.get_instance(&custom_inst.id).unwrap().expect("mariadb");
        assert_eq!(maria_after.data_dir, custom_dir.to_string_lossy());
        assert!(maria_after.config_json.contains(r#""database":"embedbay""#));

        // 4. Subsequent detection must be false (idempotent)
        let status_after = detect_legacy_migration(&target_dir);
        assert!(!status_after.pending);
    }
}
