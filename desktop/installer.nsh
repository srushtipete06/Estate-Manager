; Estate Manager runs its own Postgres (postgres.exe, pg_ctl.exe) and API (node.exe)
; from inside the install folder. If any of them is still running, Windows keeps the
; files locked and both install and uninstall fail. These macros close them first.

; Only processes started from an "Estate Manager" folder are touched, so another
; Postgres or Node on the machine is left alone. The installer and uninstaller
; themselves are never in the name list, so they never close themselves.
!define ESTATE_PS_FILTER "Get-CimInstance Win32_Process | Where-Object { @('Estate Manager.exe','node.exe','postgres.exe','pg_ctl.exe','initdb.exe') -contains $$_.Name -and $$_.ExecutablePath -like '*\Estate Manager\*' }"

Var estateRunning
Var estateOut

!macro KillEstateProcesses
  nsExec::Exec `"$SYSDIR\taskkill.exe" /F /T /IM "${APP_EXECUTABLE_FILENAME}"`
  Pop $estateOut
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "${ESTATE_PS_FILTER} | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }"`
  Pop $estateOut
  Sleep 1500
!macroend

; Leaves "1" in $estateRunning when any Estate Manager process is still running.
!macro EstateStillRunning
  nsExec::ExecToStack `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "if (@(${ESTATE_PS_FILTER}).Count -gt 0) { '1' } else { '0' }"`
  Pop $estateOut
  Pop $estateRunning
  StrCpy $estateRunning $estateRunning 1
!macroend

; Used by both the installer and the uninstaller instead of electron-builder's own
; check, which only looks for the main window and stops with "cannot be closed".
!macro customCheckAppRunning
  !insertmacro KillEstateProcesses
  !insertmacro EstateStillRunning
  ${If} $estateRunning == "1"
    ; Still running: it was most likely started with admin rights (for example from
    ; the installer's "Run" checkbox). Ask Windows for permission to close it.
    DetailPrint "Closing Estate Manager with administrator permission..."
    nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '$SYSDIR\WindowsPowerShell\v1.0\powershell.exe' -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-Command','Get-CimInstance Win32_Process | Where-Object { @(''Estate Manager.exe'',''node.exe'',''postgres.exe'',''pg_ctl.exe'',''initdb.exe'') -contains $$_.Name -and $$_.ExecutablePath -like ''*\Estate Manager\*'' } | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }'"`
    Pop $estateOut
    Sleep 1500
    !insertmacro EstateStillRunning
    ${If} $estateRunning == "1"
      MessageBox MB_OK|MB_ICONEXCLAMATION "Estate Manager is still running in the background and could not be closed.$\r$\n$\r$\nPlease restart the computer, then run this again without opening Estate Manager." /SD IDOK
      SetErrorLevel 2
      Quit
    ${EndIf}
  ${EndIf}
!macroend

!macro customInit
  !insertmacro KillEstateProcesses
!macroend

!macro customUnInit
  !insertmacro KillEstateProcesses
!macroend

!macro customUnInstall
  !insertmacro KillEstateProcesses
!macroend

; When the previous version's uninstaller fails (older builds could not close the
; database and returned error 2), do not abort the update: close everything again
; and remove the old program files here. The data folder in AppData\Roaming stays.
!macro EstateRecoverFailedUninstall
  ${If} $R0 != 0
  ${AndIf} $INSTDIR != ""
  ${AndIf} ${FileExists} "$INSTDIR\resources\*.*"
    DetailPrint "Previous version did not uninstall cleanly (code $R0). Removing its files directly."
    !insertmacro KillEstateProcesses
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
    Delete "$INSTDIR\*.*"
    ClearErrors
  ${EndIf}
!macroend

!macro customUnInstallCheck
  !insertmacro EstateRecoverFailedUninstall
!macroend

!macro customUnInstallCheckCurrentUser
  !insertmacro EstateRecoverFailedUninstall
!macroend
