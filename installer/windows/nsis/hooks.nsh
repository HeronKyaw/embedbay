; Emvect NSIS installer hooks
; Referenced from backend/tauri.conf.json via bundle.windows.nsis.installerHooks

; Crisp 2x HiDPI bitmap scaling & right-aligned brand badge on standard light MUI2 dialogs
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH FitControl
!define MUI_HEADERIMAGE_BITMAP_STRETCH FitControl
!define MUI_HEADERIMAGE_UNBITMAP_STRETCH FitControl
!define MUI_HEADERIMAGE_RIGHT

!macro NSIS_HOOK_PREINSTALL
  ; Gracefully close any running Emvect or legacy EmbedBay tray instances before overwriting binaries
  nsExec::ExecToStack 'taskkill /F /IM Emvect.exe'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM emvect.exe'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM EmbedBay.exe'
  Pop $0
  Pop $1
  nsExec::ExecToStack 'taskkill /F /IM embedbay.exe'
  Pop $0
  Pop $1

  ; Silently remove legacy EmbedBay per-user installation so users do not end up with
  ; duplicate Start Menu / Add & Remove Programs entries.
  ; Because EmbedBay's uninstaller checks `IfSilent keepData`, %LOCALAPPDATA%\com.embedbay.app
  ; is preserved for Emvect's guided first-launch migration.
  IfFileExists "$LOCALAPPDATA\EmbedBay\uninstall.exe" 0 skipLegacyUninstall
    ExecWait '"$LOCALAPPDATA\EmbedBay\uninstall.exe" /S _?=$LOCALAPPDATA\EmbedBay'
    Delete "$LOCALAPPDATA\EmbedBay\uninstall.exe"
    RMDir "$LOCALAPPDATA\EmbedBay"
  skipLegacyUninstall:
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Never wipe user data during silent upgrades or automated uninstalls
  IfSilent keepData

  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON1 "Do you want to keep your local Emvect vector databases and instance data in %LOCALAPPDATA%?$\r$\n$\r$\nSelect YES to keep your data, or NO to permanently delete all local instances and downloaded engines." IDYES keepData
  RMDir /r "$LOCALAPPDATA\com.emvect.app"
  RMDir /r "$LOCALAPPDATA\Emvect"

  keepData:
!macroend
