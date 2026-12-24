Unicode true
RequestExecutionLevel user
ManifestDPIAware true
!include "MUI2.nsh"
!include "x64.nsh"
!include "Sections.nsh"
!define APPKEY "Software\MySoft\EGit\Setup"
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\MySoft.EGit"
!define BASE "$LOCALAPPDATA\Programs\MySoft\EGit"
!define SIZE_ROOT "Software\Classes"
Name "EGit"
OutFile "${OUTPUT_FILE}"
InstallDir "${BASE}"
ShowInstDetails nevershow
ShowUninstDetails nevershow
SetCompressor /SOLID lzma
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "EGit"
VIAddVersionKey "FileDescription" "EGit - Установка для текущего пользователя"
VIAddVersionKey "ProductVersion" "${APP_VERSION}"
VIAddVersionKey "FileVersion" "${APP_VERSION}"
VIAddVersionKey "CompanyName" "MySoft"
VIAddVersionKey "LegalCopyright" "MySoft"
!ifdef SIGNTOOL
  !uninstfinalize '"${SIGNTOOL}" sign /sha1 ${THUMB} /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 "%1"' = 0
  !uninstfinalize '"${SIGNTOOL}" verify /pa "%1"' = 0
!endif

!define MUI_ICON "..\crates\gui\icons\icon.ico"
!define MUI_UNICON "..\crates\gui\icons\icon.ico"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_COMPONENTSPAGE_TEXT_TOP "Установка только для текущего пользователя. Нужны Git и WebView2. Закройте EGit перед обновлением."
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"

!macro MenuItem Group Id Title Exe Arg Flag
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "" "${Title}"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "Icon" "$INSTDIR\${Exe}.exe"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}\command" "" '"$INSTDIR\${Exe}.exe" "${Arg}" ${Flag}'
!macroend

!macro AddMenu Group Arg
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "MUIVerb" "EGit"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "Icon" "$INSTDIR\egit-gui.exe"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "SubCommands" ""
  !insertmacro MenuItem "${Group}" 00 "Открыть в EGit" egit-gui "${Arg}" "--open"
  !insertmacro MenuItem "${Group}" 01 "Изменения" egit-gui "${Arg}" "--changes"
  !insertmacro MenuItem "${Group}" 11 "Разово в GUI" egit-gui "${Arg}" "--gui"
  !insertmacro MenuItem "${Group}" 12 "Разово в консоли EGit" egit-gui "${Arg}" "--console"
  !insertmacro MenuItem "${Group}" 02 "История и сравнение" egit-gui "${Arg}" "--history"
  !insertmacro MenuItem "${Group}" 03 "Открыть в терминале" egit-tui "${Arg}" ""
  !insertmacro MenuItem "${Group}" 04 "Граф в терминале" egit-tui "${Arg}" "--history"
  !if "${Group}" == "*"
    !insertmacro MenuItem "${Group}" 08 "Сравнить с HEAD" egit-gui "${Arg}" "--head"
    !insertmacro MenuItem "${Group}" 09 "Добавить в индекс..." egit-gui "${Arg}" "--stage"
    !insertmacro MenuItem "${Group}" 10 "Убрать из индекса..." egit-gui "${Arg}" "--unstage"
    !insertmacro MenuItem "${Group}" 07 "Авторы строк (blame)" egit-gui "${Arg}" "--blame"
  !else
    !insertmacro MenuItem "${Group}" 10 "Только проекты с правками..." egit-gui "${Arg}" "--dirty"
    !insertmacro MenuItem "${Group}" 05 "Найти вложенные репозитории" egit-gui "${Arg}" "--projects"
    !insertmacro MenuItem "${Group}" 06 "Создать репозиторий..." egit-gui "${Arg}" "--new"
  !endif
!macroend

!macro RemoveMenu Group
  ReadRegStr $0 HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "Icon"
  ${If} $0 == "$INSTDIR\egit-gui.exe"
    DeleteRegKey HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit"
  ${EndIf}
!macroend

!macro RemoveMenus
  !insertmacro RemoveMenu "*"
  !insertmacro RemoveMenu "Directory"
  !insertmacro RemoveMenu "Directory\Background"
!macroend

Section "EGit и ярлыки в меню «Пуск»" Main
  SectionIn RO
  StrCpy $INSTDIR "${BASE}"
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR"
  File "${DIST_DIR}\egit.exe"
  File "${DIST_DIR}\egit-gui.exe"
  File "${DIST_DIR}\egit-tui.exe"
  File "${DIST_DIR}\context-menu.ps1"
  File "${DIST_DIR}\native.md"
  File "${DIST_DIR}\build.md"
  File "${DIST_DIR}\README.md"
  File "${DIST_DIR}\LICENSE"
  File "${DIST_DIR}\THIRD_PARTY_NOTICES.txt"
  ClearErrors
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\MySoft EGit"
  CreateShortcut "$SMPROGRAMS\MySoft EGit\EGit.lnk" "$INSTDIR\egit-gui.exe"
  CreateShortcut "$SMPROGRAMS\MySoft EGit\EGit Terminal.lnk" "$INSTDIR\egit-tui.exe" "" "$INSTDIR\egit-gui.exe"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "MySoft EGit"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\egit-gui.exe"
  WriteRegStr HKCU "${UNINSTALL}" "Publisher" "MySoft"
  WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  IfErrors 0 +2
    Abort "Не удалось создать ярлыки или зарегистрировать приложение."
  ReadRegDWORD $0 HKCU "${APPKEY}" "Desktop"
  ${If} $0 == 1
    Delete "$DESKTOP\MySoft EGit.lnk"
  ${EndIf}
  !insertmacro RemoveMenus
  WriteRegDWORD HKCU "${APPKEY}" "Menu" 0
  WriteRegDWORD HKCU "${APPKEY}" "Desktop" 0
SectionEnd

Section /o "Команды EGit в Проводнике" Explorer
  ClearErrors
  !insertmacro AddMenu "*" "%1"
  !insertmacro AddMenu "Directory" "%1"
  !insertmacro AddMenu "Directory\Background" "%V"
  WriteRegDWORD HKCU "${APPKEY}" "Menu" 1
  IfErrors 0 +2
    Abort "Не удалось добавить команды Проводника."
SectionEnd

Section /o "Ярлык на рабочем столе" DesktopLink
  ClearErrors
  CreateShortcut "$DESKTOP\MySoft EGit.lnk" "$INSTDIR\egit-gui.exe"
  WriteRegDWORD HKCU "${APPKEY}" "Desktop" 1
  IfErrors 0 +2
    Abort "Не удалось создать ярлык на рабочем столе."
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${Main} "Графический клиент, терминал и CLI. Папка установки — $INSTDIR."
  !insertmacro MUI_DESCRIPTION_TEXT ${Explorer} "История и изменения файла, поиск проектов в папке, запуск терминала и создание репозитория."
  !insertmacro MUI_DESCRIPTION_TEXT ${DesktopLink} "Открывать графический клиент с рабочего стола."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Нужна 64-разрядная версия Windows." /SD IDOK
    Abort
  ${EndIf}
  SetRegView 64
  ReadRegDWORD $0 HKCU "${APPKEY}" "Menu"
  ${If} $0 == 1
    !insertmacro SelectSection ${Explorer}
  ${EndIf}
  ReadRegDWORD $0 HKCU "${APPKEY}" "Desktop"
  ${If} $0 == 1
    !insertmacro SelectSection ${DesktopLink}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ${If} $INSTDIR != "${BASE}"
    Abort "Откройте программу удаления из папки установки EGit."
  ${EndIf}
  ClearErrors
  Delete "$INSTDIR\egit.exe"
  Delete "$INSTDIR\egit-gui.exe"
  Delete "$INSTDIR\egit-tui.exe"
  IfErrors 0 +2
    Abort "Закройте EGit и повторите удаление."
  !insertmacro RemoveMenus
  ReadRegDWORD $0 HKCU "${APPKEY}" "Desktop"
  ${If} $0 == 1
    Delete "$DESKTOP\MySoft EGit.lnk"
  ${EndIf}
  Delete "$SMPROGRAMS\MySoft EGit\EGit.lnk"
  Delete "$SMPROGRAMS\MySoft EGit\EGit Terminal.lnk"
  RMDir "$SMPROGRAMS\MySoft EGit"
  DeleteRegKey HKCU "${APPKEY}"
  DeleteRegKey HKCU "${UNINSTALL}"
  Delete "$INSTDIR\context-menu.ps1"
  Delete "$INSTDIR\native.md"
  Delete "$INSTDIR\build.md"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
