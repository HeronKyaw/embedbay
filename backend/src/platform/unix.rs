use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::process::CommandExt;
use std::path::Path;

/// Places child processes in their own POSIX process group (`pgid == pid`) so
/// graceful stop (`SIGTERM`) and force kill (`SIGKILL`) can target the full process tree.
pub fn configure_std_command(cmd: &mut std::process::Command) {
    cmd.process_group(0);
}

/// Places async child processes in their own POSIX process group (`pgid == pid`).
pub fn configure_tokio_command(cmd: &mut tokio::process::Command) {
    cmd.process_group(0);
}

/// Ensures an extracted binary has executable permission bits set on Unix.
pub fn ensure_executable(path: &Path) -> Result<(), String> {
    let metadata = fs::metadata(path)
        .map_err(|e| format!("Failed to read permissions for {}: {}", path.display(), e))?;
    let mut perms = metadata.permissions();
    let mode = perms.mode();
    let next_mode = if mode & 0o111 == 0 {
        mode | 0o755
    } else {
        mode
    };
    if next_mode != mode {
        perms.set_mode(next_mode);
        fs::set_permissions(path, perms)
            .map_err(|e| format!("Failed to set executable bit on {}: {}", path.display(), e))?;
    }
    Ok(())
}

fn send_signal_to_group_or_pid(pid: u32, signal: libc::c_int, sig_name: &str) -> Result<(), String> {
    if pid == 0 {
        return Err("Refusing to signal PID 0".to_string());
    }
    let pgid = -(pid as libc::pid_t);
    // SAFETY: `libc::kill` with a negative PID targets the process group created via `process_group(0)`.
    let group_rc = unsafe { libc::kill(pgid, signal) };
    if group_rc == 0 {
        return Ok(());
    }
    let group_err = std::io::Error::last_os_error();
    if group_err.raw_os_error() == Some(libc::ESRCH) {
        // Fallback to signaling the single PID in case the process changed its group or already exited.
        let pid_rc = unsafe { libc::kill(pid as libc::pid_t, signal) };
        if pid_rc == 0 {
            return Ok(());
        }
        let pid_err = std::io::Error::last_os_error();
        if pid_err.raw_os_error() == Some(libc::ESRCH) {
            return Ok(());
        }
        return Err(format!(
            "kill({}, {}) failed: {}",
            pid, sig_name, pid_err
        ));
    }
    Err(format!(
        "kill(-{}, {}) failed: {}",
        pid, sig_name, group_err
    ))
}

pub fn graceful_stop_process(pid: u32) -> Result<(), String> {
    send_signal_to_group_or_pid(pid, libc::SIGTERM, "SIGTERM")
}

pub fn force_kill_process_tree(pid: u32) -> Result<(), String> {
    send_signal_to_group_or_pid(pid, libc::SIGKILL, "SIGKILL")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ensure_executable_adds_exec_bits() {
        let dir = tempfile::tempdir().expect("temp dir");
        let bin = dir.path().join("mock-bin");
        fs::write(&bin, b"#!/bin/sh\nexit 0\n").expect("write");
        fs::set_permissions(&bin, fs::Permissions::from_mode(0o644)).expect("chmod 644");

        ensure_executable(&bin).expect("ensure executable");
        let mode = fs::metadata(&bin).expect("stat").permissions().mode();
        assert_ne!(mode & 0o111, 0, "executable bits must be set");
    }

    #[test]
    fn process_group_graceful_stop_and_force_kill_work() {
        let mut cmd = std::process::Command::new("/bin/sh");
        cmd.args(["-c", "sleep 30"]);
        configure_std_command(&mut cmd);
        let mut child = cmd.spawn().expect("spawn sleep");
        let pid = child.id();

        graceful_stop_process(pid).expect("SIGTERM process group");
        let status = child.wait().expect("wait child");
        assert!(!status.success());

        // Signaling an already-exited PID should be idempotent (ESRCH -> Ok)
        force_kill_process_tree(pid).expect("SIGKILL exited process is Ok");
    }
}
