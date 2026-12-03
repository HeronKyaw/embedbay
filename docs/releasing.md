# Releasing Emvect (Windows)

This document covers preparing cryptographic update signing keys, optional Windows Authenticode signing, GitHub Actions CI/CD, and release verification.

---

## 1. Configure Tauri Auto-Updater Keys & Endpoint

Emvect ships `tauri-plugin-updater` configured in `backend/tauri.conf.json`. **Before publishing your first production release**, replace the placeholder public key and repository URL:

1. Generate an Ed25519 signing keypair locally (never commit the private key):
   ```powershell
   npx tauri signer generate -w $HOME\.tauri\emvect.key
   ```
2. Copy the generated base64 **public key** into `backend/tauri.conf.json` under `plugins.updater.pubkey`.
3. Update `plugins.updater.endpoints` in `backend/tauri.conf.json` to point at your real GitHub repository:
   ```json
   "endpoints": [
     "https://github.com/<owner>/<repo>/releases/latest/download/latest.json"
   ]
   ```
4. Add the private key and password to **GitHub Repository Secrets**:
   - `TAURI_SIGNING_PRIVATE_KEY` — contents of `$HOME\.tauri\emvect.key`
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` — passphrase used when generating the key

---

## 2. Windows Authenticode Code Signing (Optional)

Without an Authenticode certificate, Windows SmartScreen displays a first-launch warning on unsigned community builds (**More info → Run anyway**).

### Current Community Distribution (Unsigned Installers + Ed25519 Updater)

- Public Windows installers (`Emvect_<ver>_x64-setup.exe` and `Emvect_<ver>_x64_en-US.msi`) are built directly from tagged commits in GitHub Actions without a commercial Authenticode certificate.
- In-app self-updates remain cryptographically verified via Tauri's Ed25519 updater keypair (`TAURI_SIGNING_PRIVATE_KEY` / `plugins.updater.pubkey`).

### Optional: Commercial Certificate or Azure Artifact Signing

1. Obtain an EV / OV code-signing certificate or Azure Artifact Signing setup.
2. Store certificate secrets (`WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`, or Azure credentials) in GitHub Secrets.
3. Configure `bundle.windows.signCommand` in `backend/tauri.conf.json` and uncomment the certificate env vars in `.github/workflows/release-windows.yml`.

---

## 3. Automated CI/CD Workflow (`.github/workflows/release-windows.yml`)

The workflow triggers automatically on version tags matching `v*.*.*` (or manually via `workflow_dispatch`):

1. Checks out the repository and installs Node 22 + Rust (`x86_64-pc-windows-msvc`).
2. Runs `cargo test --manifest-path backend/Cargo.toml`, `npm --prefix frontend test`, and `npm --prefix frontend run build`.
3. Executes `tauri-apps/tauri-action@v0` targeting `projectPath: backend` with `includeUpdaterJson: true`.
4. Uploads `Emvect_<ver>_x64-setup.exe`, `Emvect_<ver>_x64_en-US.msi`, `.sig` updater signatures, and `latest.json` into a **draft GitHub Release**.

Ensure the version in `package.json`, `frontend/package.json`, `backend/Cargo.toml`, and `backend/tauri.conf.json` matches the git tag (e.g., `0.1.1` for `v0.1.1`).

---

## 4. Installer Customization Details

- **Branded 2× HiDPI Theme Assets (`scripts/generate-installer-assets.ps1`):**
  - Generates 2× HiDPI 24-bit Windows BMP assets styled for crisp white/light Windows installer dialogs with Emvect's Deep Harbor Charcoal (`#090C12` / `#10151F`) and Bay Teal (`#14B8A6` / `#38BDF8`) brand accents from `frontend/app/styles/theme.css` and `installer/icons/icon.png`:
    - `installer/windows/nsis/sidebar.bmp` (328×628) & `installer/windows/nsis/header.bmp` (300×114)
    - `installer/windows/wix/dialog.bmp` (986×624) & `installer/windows/wix/banner.bmp` (986×116)
  - Re-run `powershell -ExecutionPolicy Bypass -File scripts/generate-installer-assets.ps1` whenever the app icon or theme colors change.
- **NSIS Hooks (`installer/windows/nsis/hooks.nsh`):**
  - Enables `FitControl` HiDPI bitmap scaling and right-aligned header branding (`MUI_HEADERIMAGE_RIGHT`) on Tauri's standard light MUI2 installer dialogs.
  - `NSIS_HOOK_PREINSTALL` terminates any background tray `Emvect.exe` process before overwriting files during interactive/silent upgrades.
  - `NSIS_HOOK_PREUNINSTALL` skips prompts when running silently (`IfSilent keepData`) and otherwise prompts users whether to keep or delete `%LOCALAPPDATA%\com.emvect.app` and `%LOCALAPPDATA%\Emvect`.
- **WiX Fragment (`installer/windows/wix/emvect-registry.wxs`):**
  - Pins a fixed `upgradeCode` (`7C3D4A1E-8B2F-4F1A-9D6C-5E8A1B2C3D4E`) in `backend/tauri.conf.json` for clean MSI in-place upgrades and writes `HKCU\Software\Emvect` metadata via `EmvectRegistryComponent`.
- **Verification Script:**
  Run `powershell -ExecutionPolicy Bypass -File scripts/verify-release.ps1` after building to verify `.exe` + `.msi` artifact paths, file sizes, SHA-256 checksums, and Authenticode signature status.
