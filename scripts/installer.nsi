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
BrandingText "MySoft EGit"
OutFile "${OUTPUT_FILE}"
InstallDir "${BASE}"
ShowInstDetails nevershow
ShowUninstDetails nevershow
SetCompressor /SOLID lzma
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey "ProductName" "EGit"
VIAddVersionKey "FileDescription" "EGit per-user installer"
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
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "artwork\header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "artwork\header.bmp"
!define MUI_WELCOMEFINISHPAGE_BITMAP "artwork\wizard.bmp"
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_SMALLDESC
!define MUI_COMPONENTSPAGE_TEXT_TOP "$(EgitIntro)"
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Arabic"
!insertmacro MUI_LANGUAGE "Spanish"

!macro Translations ID EN RU ZH DE FR AR ES
  LangString Egit${ID} ${LANG_ENGLISH} "${EN}"
  LangString Egit${ID} ${LANG_RUSSIAN} "${RU}"
  LangString Egit${ID} ${LANG_SIMPCHINESE} "${ZH}"
  LangString Egit${ID} ${LANG_GERMAN} "${DE}"
  LangString Egit${ID} ${LANG_FRENCH} "${FR}"
  LangString Egit${ID} ${LANG_ARABIC} "${AR}"
  LangString Egit${ID} ${LANG_SPANISH} "${ES}"
!macroend

!macro MenuLabels ID
  !searchparse /file "context-menu.ps1" "${ID}|" EN "|" RU "|" ZH "|" DE "|" FR "|" AR "|" ES
  !insertmacro Translations "${ID}" "${EN}" "${RU}" "${ZH}" "${DE}" "${FR}" "${AR}" "${ES}"
  !undef EN
  !undef RU
  !undef ZH
  !undef DE
  !undef FR
  !undef AR
  !undef ES
!macroend
!insertmacro MenuLabels Open
!insertmacro MenuLabels Changes
!insertmacro MenuLabels History
!insertmacro MenuLabels Terminal
!insertmacro MenuLabels Graph
!insertmacro MenuLabels Gui
!insertmacro MenuLabels Console
!insertmacro MenuLabels Projects
!insertmacro MenuLabels Dirty
!insertmacro MenuLabels New
!insertmacro MenuLabels Head
!insertmacro MenuLabels Stage
!insertmacro MenuLabels Unstage
!insertmacro MenuLabels Blame

!insertmacro Translations Intro "Current user only. Requires Git and WebView2. Close EGit before updating." "Установка только для текущего пользователя. Нужны Git и WebView2. Закройте EGit перед обновлением." "仅为当前用户安装。需要 Git 和 WebView2。更新前请关闭 EGit。" "Nur für den aktuellen Benutzer. Git und WebView2 erforderlich. Vor dem Update EGit schließen." "Utilisateur actuel uniquement. Git et WebView2 requis. Fermez EGit avant la mise à jour." "للمستخدم الحالي فقط. يلزم Git وWebView2. أغلق EGit قبل التحديث." "Solo para el usuario actual. Requiere Git y WebView2. Cierra EGit antes de actualizar."
!insertmacro Translations MainTitle "EGit and Start menu shortcuts" "EGit и ярлыки в меню «Пуск»" "EGit 和开始菜单快捷方式" "EGit und Startmenüeinträge" "EGit et raccourcis du menu Démarrer" "EGit واختصارات قائمة ابدأ" "EGit y accesos del menú Inicio"
!insertmacro Translations RegisterFailed "Could not create shortcuts or register EGit." "Не удалось создать ярлыки или зарегистрировать приложение." "无法创建快捷方式或注册应用。" "Verknüpfungen oder Registrierung fehlgeschlagen." "Création des raccourcis ou enregistrement impossible." "تعذر إنشاء الاختصارات أو تسجيل التطبيق." "No se pudieron crear accesos o registrar la aplicación."
!insertmacro Translations ExplorerTitle "EGit commands in Explorer" "Команды EGit в Проводнике" "资源管理器中的 EGit 命令" "EGit-Befehle im Explorer" "Commandes EGit dans l’Explorateur" "أوامر EGit في المستكشف" "Comandos de EGit en el Explorador"
!insertmacro Translations ExplorerFailed "Could not add Explorer commands." "Не удалось добавить команды Проводника." "无法添加资源管理器命令。" "Explorer-Befehle konnten nicht hinzugefügt werden." "Impossible d’ajouter les commandes de l’Explorateur." "تعذرت إضافة أوامر المستكشف." "No se pudieron añadir comandos al Explorador."
!insertmacro Translations DesktopTitle "Desktop shortcut" "Ярлык на рабочем столе" "桌面快捷方式" "Desktopverknüpfung" "Raccourci sur le bureau" "اختصار سطح المكتب" "Acceso en el escritorio"
!insertmacro Translations DesktopFailed "Could not create desktop shortcut." "Не удалось создать ярлык на рабочем столе." "无法创建桌面快捷方式。" "Desktopverknüpfung konnte nicht erstellt werden." "Impossible de créer le raccourci sur le bureau." "تعذر إنشاء اختصار سطح المكتب." "No se pudo crear el acceso en el escritorio."
!insertmacro Translations MainHelp "GUI, terminal and CLI in $INSTDIR." "Графический клиент, терминал и CLI. Папка установки: $INSTDIR." "图形界面、终端和 CLI 安装在 $INSTDIR。" "GUI, Terminal und CLI in $INSTDIR." "Interface graphique, terminal et CLI dans $INSTDIR." "الواجهة الرسومية والطرفية وسطر الأوامر في $INSTDIR." "GUI, terminal y CLI en $INSTDIR."
!insertmacro Translations ExplorerHelp "Inspect changes and history, find projects, launch the terminal or create a repository." "История и изменения файла, поиск проектов в папке, запуск терминала и создание репозитория." "查看历史和更改、查找项目、启动终端和创建仓库。" "Verlauf und Änderungen prüfen, Projekte suchen, Terminal starten oder Repository erstellen." "Historique et changements, recherche de projets, terminal et création de dépôt." "عرض السجل والتغييرات والبحث عن مشاريع وفتح الطرفية وإنشاء مستودع." "Ver historial y cambios, buscar proyectos, abrir terminal y crear repositorios."
!insertmacro Translations DesktopHelp "Open the GUI from the desktop." "Открывать графический клиент с рабочего стола." "从桌面打开图形界面。" "GUI vom Desktop öffnen." "Ouvrir l’interface graphique depuis le bureau." "فتح الواجهة من سطح المكتب." "Abrir la interfaz gráfica desde el escritorio."
!insertmacro Translations Windows64 "64-bit Windows required." "Нужна 64-разрядная версия Windows." "需要 64 位 Windows。" "64-Bit-Windows erforderlich." "Windows 64 bits requis." "يلزم Windows بمعمارية 64 بت." "Se requiere Windows de 64 bits."
!insertmacro Translations UninstallFolder "Run the uninstaller from the EGit installation folder." "Откройте программу удаления из папки установки EGit." "请从 EGit 安装目录运行卸载程序。" "Deinstallation im EGit-Installationsordner starten." "Lancez la désinstallation depuis le dossier d’installation d’EGit." "شغّل أداة الإزالة من مجلد تثبيت EGit." "Ejecuta el desinstalador en la carpeta de instalación de EGit."
!insertmacro Translations CloseApp "Close EGit and retry uninstalling." "Закройте EGit и повторите удаление." "关闭 EGit 后重试卸载。" "EGit schließen und Deinstallation wiederholen." "Fermez EGit et réessayez." "أغلق EGit وأعد محاولة الإزالة." "Cierra EGit y vuelve a desinstalar."

!macro ReadLanguage
  StrCpy $LANGUAGE ${LANG_ENGLISH}
  ClearErrors
  FileOpen $0 "$APPDATA\MySoft\EGit\language" r
  ${IfNot} ${Errors}
    StrCpy $2 ""
    FileRead $0 $1 2
    FileRead $0 $2 1
    FileClose $0
    ${If} $2 == ""
    ${OrIf} $2 == "$\r"
    ${OrIf} $2 == "$\n"
      ${If} $1 == "ru"
        StrCpy $LANGUAGE ${LANG_RUSSIAN}
      ${ElseIf} $1 == "zh"
        StrCpy $LANGUAGE ${LANG_SIMPCHINESE}
      ${ElseIf} $1 == "de"
        StrCpy $LANGUAGE ${LANG_GERMAN}
      ${ElseIf} $1 == "fr"
        StrCpy $LANGUAGE ${LANG_FRENCH}
      ${ElseIf} $1 == "ar"
        StrCpy $LANGUAGE ${LANG_ARABIC}
      ${ElseIf} $1 == "es"
        StrCpy $LANGUAGE ${LANG_SPANISH}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

!macro MenuItem Group Id Title Exe Arg Flag
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "" "${Title}"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "Icon" "$INSTDIR\${Exe}.exe"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}\command" "" '"$INSTDIR\${Exe}.exe" "${Arg}" ${Flag}'
!macroend

!macro AddMenu Group Arg
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "MUIVerb" "EGit"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "Icon" "$INSTDIR\egit-gui.exe"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "SubCommands" ""
  !insertmacro MenuItem "${Group}" 00 "$(EgitOpen)" egit-gui "${Arg}" "--open"
  !insertmacro MenuItem "${Group}" 01 "$(EgitChanges)" egit-gui "${Arg}" "--changes"
  !insertmacro MenuItem "${Group}" 11 "$(EgitGui)" egit-gui "${Arg}" "--gui"
  !insertmacro MenuItem "${Group}" 12 "$(EgitConsole)" egit-gui "${Arg}" "--console"
  !insertmacro MenuItem "${Group}" 02 "$(EgitHistory)" egit-gui "${Arg}" "--history"
  !insertmacro MenuItem "${Group}" 03 "$(EgitTerminal)" egit-tui "${Arg}" ""
  !insertmacro MenuItem "${Group}" 04 "$(EgitGraph)" egit-tui "${Arg}" "--history"
  !if "${Group}" == "*"
    !insertmacro MenuItem "${Group}" 08 "$(EgitHead)" egit-gui "${Arg}" "--head"
    !insertmacro MenuItem "${Group}" 09 "$(EgitStage)" egit-gui "${Arg}" "--stage"
    !insertmacro MenuItem "${Group}" 10 "$(EgitUnstage)" egit-gui "${Arg}" "--unstage"
    !insertmacro MenuItem "${Group}" 07 "$(EgitBlame)" egit-gui "${Arg}" "--blame"
  !else
    !insertmacro MenuItem "${Group}" 10 "$(EgitDirty)" egit-gui "${Arg}" "--dirty"
    !insertmacro MenuItem "${Group}" 05 "$(EgitProjects)" egit-gui "${Arg}" "--projects"
    !insertmacro MenuItem "${Group}" 06 "$(EgitNew)" egit-gui "${Arg}" "--new"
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

Section "$(EgitMainTitle)" Main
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
    Abort "$(EgitRegisterFailed)"
  ReadRegDWORD $0 HKCU "${APPKEY}" "Desktop"
  ${If} $0 == 1
    Delete "$DESKTOP\MySoft EGit.lnk"
  ${EndIf}
  !insertmacro RemoveMenus
  WriteRegDWORD HKCU "${APPKEY}" "Menu" 0
  WriteRegDWORD HKCU "${APPKEY}" "Desktop" 0
SectionEnd

Section /o "$(EgitExplorerTitle)" Explorer
  ClearErrors
  !insertmacro AddMenu "*" "%1"
  !insertmacro AddMenu "Directory" "%1"
  !insertmacro AddMenu "Directory\Background" "%V"
  WriteRegDWORD HKCU "${APPKEY}" "Menu" 1
  IfErrors 0 +2
    Abort "$(EgitExplorerFailed)"
SectionEnd

Section /o "$(EgitDesktopTitle)" DesktopLink
  ClearErrors
  CreateShortcut "$DESKTOP\MySoft EGit.lnk" "$INSTDIR\egit-gui.exe"
  WriteRegDWORD HKCU "${APPKEY}" "Desktop" 1
  IfErrors 0 +2
    Abort "$(EgitDesktopFailed)"
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${Main} "$(EgitMainHelp)"
  !insertmacro MUI_DESCRIPTION_TEXT ${Explorer} "$(EgitExplorerHelp)"
  !insertmacro MUI_DESCRIPTION_TEXT ${DesktopLink} "$(EgitDesktopHelp)"
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function un.onInit
  !insertmacro ReadLanguage
FunctionEnd

Function .onInit
  !insertmacro ReadLanguage
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "$(EgitWindows64)" /SD IDOK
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
    Abort "$(EgitUninstallFolder)"
  ${EndIf}
  ClearErrors
  Delete "$INSTDIR\egit.exe"
  Delete "$INSTDIR\egit-gui.exe"
  Delete "$INSTDIR\egit-tui.exe"
  IfErrors 0 +2
    Abort "$(EgitCloseApp)"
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
