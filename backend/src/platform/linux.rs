use std::path::Path;

use super::unix;

pub fn configure_std_command(cmd: &mut std::process::Command) {
    unix::configure_std_command(cmd);
}

pub fn configure_tokio_command(cmd: &mut tokio::process::Command) {
    unix::configure_tokio_command(cmd);
}

pub fn ensure_executable(path: &Path) -> Result<(), String> {
    unix::ensure_executable(path)
}

pub fn graceful_stop_process(pid: u32) -> Result<(), String> {
    unix::graceful_stop_process(pid)
}

pub fn force_kill_process_tree(pid: u32) -> Result<(), String> {
    unix::force_kill_process_tree(pid)
}

pub fn open_path_in_file_manager(path: &Path) -> Result<(), String> {
    let target = if path.is_file() {
        path.parent().unwrap_or(path)
    } else {
        path
    };
    let mut cmd = std::process::Command::new("xdg-open");
    cmd.arg(target);
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Failed to launch file manager: {}", e))
}

pub fn open_external_url(url: &str) -> Result<(), String> {
    let mut cmd = std::process::Command::new("xdg-open");
    cmd.arg(url);
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Failed to open URL: {}", e))
}

pub fn keyring_backend_name() -> &'static str {
    "Linux Secret Service"
}

pub fn migrate_legacy_autostart_registry() -> bool {
    false
}
