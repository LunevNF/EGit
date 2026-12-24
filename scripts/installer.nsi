Unicode true
RequestExecutionLevel user
ManifestDPIAware true
!include "MUI2.nsh"
!include "x64.nsh"
!include "Sections.nsh"
!include "Win\COM.nsh"
!define APPKEY "Software\MySoft\EGit\Setup"
!define UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall\MySoft.EGit"
!define BASE "$LOCALAPPDATA\Programs\EGit"
!define LEGACY "$LOCALAPPDATA\Programs\MySoft\EGit"
!define SIZE_ROOT "Software\Classes"
Name "EGit"
BrandingText "EGit"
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
VIAddVersionKey "CompanyName" "LunevNF"
VIAddVersionKey "LegalCopyright" "LunevNF"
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
!macro ForEachMenuCommand Action
  !insertmacro ${Action} Open
  !insertmacro ${Action} Changes
  !insertmacro ${Action} History
  !insertmacro ${Action} Terminal
  !insertmacro ${Action} Graph
  !insertmacro ${Action} Gui
  !insertmacro ${Action} Console
  !insertmacro ${Action} Projects
  !insertmacro ${Action} Dirty
  !insertmacro ${Action} New
  !insertmacro ${Action} Head
  !insertmacro ${Action} Stage
  !insertmacro ${Action} Unstage
  !insertmacro ${Action} Blame
!macroend
!insertmacro ForEachMenuCommand MenuLabels
!insertmacro MenuLabels MarkRoot
!insertmacro MenuLabels UnmarkRoot
!insertmacro MenuLabels ToggleRoot
!insertmacro Translations UnsafeFolder "Check the EGit installation folder and its registration before continuing." "Проверьте папку установки EGit и её регистрацию перед продолжением." "请先检查 EGit 安装目录及注册信息。" "Vor dem Fortfahren EGit-Installationsordner und Registrierung prüfen." "Vérifiez le dossier d’installation d’EGit et son enregistrement." "تحقق من مجلد تثبيت EGit وتسجيله قبل المتابعة." "Comprueba la carpeta de instalación de EGit y su registro antes de continuar."

!macro InstallMenuIcon Command
  File "${DIST_DIR}\menu-icons\${Command}.ico"
!macroend

!macro DeleteMenuIcon Command
  Delete "$INSTDIR\menu-icons\${Command}.ico"
!macroend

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
  ; Match the primary UI language, ignoring region and script sublanguage bits.
  System::Call 'kernel32::GetUserDefaultUILanguage() i.r1'
  IntOp $1 $1 & 0x03ff
  StrCpy $LANGUAGE ${LANG_ENGLISH}
  ${If} $1 = 0x19
    StrCpy $LANGUAGE ${LANG_RUSSIAN}
  ${ElseIf} $1 = 0x04
    StrCpy $LANGUAGE ${LANG_SIMPCHINESE}
  ${ElseIf} $1 = 0x07
    StrCpy $LANGUAGE ${LANG_GERMAN}
  ${ElseIf} $1 = 0x0c
    StrCpy $LANGUAGE ${LANG_FRENCH}
  ${ElseIf} $1 = 0x01
    StrCpy $LANGUAGE ${LANG_ARABIC}
  ${ElseIf} $1 = 0x0a
    StrCpy $LANGUAGE ${LANG_SPANISH}
  ${EndIf}
  ClearErrors
  FileOpen $0 "$APPDATA\MySoft\EGit\language" r
  ${IfNot} ${Errors}
    ; Only a single preference code with optional LF or CRLF is valid.
    StrCpy $1 ""
    FileSeek $0 0 END $2
    FileSeek $0 0 SET
    ${If} $2 <= 4
      FileRead $0 $1 2
      StrCpy $2 ""
      FileRead $0 $2 2
      FileSeek $0 0 CUR $3
      FileSeek $0 0 END $4
      ${If} $3 != $4
        StrCpy $1 ""
      ${EndIf}
    ${EndIf}
    FileClose $0
    ${If} $2 == ""
    ${OrIf} $2 == "$\r"
    ${OrIf} $2 == "$\n"
    ${OrIf} $2 == "$\r$\n"
      ${If} $1 S== "en"
        StrCpy $LANGUAGE ${LANG_ENGLISH}
      ${ElseIf} $1 S== "ru"
        StrCpy $LANGUAGE ${LANG_RUSSIAN}
      ${ElseIf} $1 S== "zh"
        StrCpy $LANGUAGE ${LANG_SIMPCHINESE}
      ${ElseIf} $1 S== "de"
        StrCpy $LANGUAGE ${LANG_GERMAN}
      ${ElseIf} $1 S== "fr"
        StrCpy $LANGUAGE ${LANG_FRENCH}
      ${ElseIf} $1 S== "ar"
        StrCpy $LANGUAGE ${LANG_ARABIC}
      ${ElseIf} $1 S== "es"
        StrCpy $LANGUAGE ${LANG_SPANISH}
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ClearErrors
!macroend

!macro MenuItemWithIcon Group Id Command Icon Exe Arg Flag Flags
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "" "$(Egit${Command})"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "Icon" "$INSTDIR\menu-icons\${Icon}.ico"
  ; ECF_SEPARATORBEFORE separates terminal, project/file, staging and shell actions.
  !if ${Flags} != 0
    WriteRegDWORD HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}" "CommandFlags" ${Flags}
  !endif
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\${Id}\command" "" '"$INSTDIR\${Exe}.exe" "${Arg}" ${Flag}'
!macroend

!macro MenuItem Group Id Command Exe Arg Flag Flags
  !insertmacro MenuItemWithIcon "${Group}" "${Id}" "${Command}" "${Command}" "${Exe}" "${Arg}" "${Flag}" "${Flags}"
!macroend

!macro AddMenu Group Arg
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "MUIVerb" "EGit"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "Icon" "$INSTDIR\egit-gui.exe"
  WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit" "SubCommands" ""
  !insertmacro MenuItem "${Group}" 00 Open egit-gui "${Arg}" "--open" 0
  !insertmacro MenuItem "${Group}" 01 Changes egit-gui "${Arg}" "--changes" 0
  !insertmacro MenuItem "${Group}" 11 Gui egit-gui "${Arg}" "--gui" 0x20
  !insertmacro MenuItem "${Group}" 12 Console egit-gui "${Arg}" "--console" 0
  !insertmacro MenuItem "${Group}" 02 History egit-gui "${Arg}" "--history" 0
  !insertmacro MenuItem "${Group}" 03 Terminal egit-tui "${Arg}" "" 0x20
  !insertmacro MenuItem "${Group}" 04 Graph egit-tui "${Arg}" "--history" 0
  !if "${Group}" == "*"
    !insertmacro MenuItem "${Group}" 08 Head egit-gui "${Arg}" "--head" 0
    !insertmacro MenuItem "${Group}" 09 Stage egit-gui "${Arg}" "--stage" 0x20
    !insertmacro MenuItem "${Group}" 10 Unstage egit-gui "${Arg}" "--unstage" 0
    !insertmacro MenuItem "${Group}" 07 Blame egit-gui "${Arg}" "--blame" 0x20
  !else
    !insertmacro MenuItem "${Group}" 10 Dirty egit-gui "${Arg}" "--dirty" 0
    !insertmacro MenuItem "${Group}" 05 Projects egit-gui "${Arg}" "--projects" 0x20
    !insertmacro MenuItem "${Group}" 06 New egit-gui "${Arg}" "--new" 0
    !if "${Group}" == "Directory"
      !insertmacro MenuItemWithIcon "${Group}" 13 MarkRoot Projects egit-gui "${Arg}" "--mark-root" 0x20
      !insertmacro MenuItemWithIcon "${Group}" 14 UnmarkRoot Projects egit-gui "${Arg}" "--unmark-root" 0x20
      WriteRegStr HKCU "${SIZE_ROOT}\${Group}\shell\MySoft.EGit\shell\14" "AppliesTo" 'System.ItemPathDisplay:=""'
    !else
      !insertmacro MenuItemWithIcon "${Group}" 13 ToggleRoot Projects egit-gui "${Arg}" "--toggle-root" 0x20
    !endif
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

; Never replace an unrelated shortcut. Read its stored target without resolving
; or launching it. Keep links with custom arguments or unreadable metadata.
!macro RemoveOwnedLink Link Exe
  ${If} ${FileExists} "${Link}"
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
    ${If} $0 P<> 0
      ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
      ${If} $1 P<> 0
        ${IPersistFile::Load} $1 '("${Link}",${STGM_READ}).r2'
        ${If} $2 = 0
          ${IShellLink::GetPath} $0 '(.r3,${NSIS_MAX_STRLEN},0,4).r2'
          ${If} $2 = 0
          ${AndIf} $3 == "$INSTDIR\${Exe}.exe"
            ${IShellLink::GetArguments} $0 '(.r4,${NSIS_MAX_STRLEN}).r2'
            ${If} $2 = 0
            ${AndIf} $4 == ""
              Delete "${Link}"
            ${EndIf}
          ${EndIf}
        ${EndIf}
        ${IUnknown::Release} $1 ""
      ${EndIf}
      ${IUnknown::Release} $0 ""
    ${EndIf}
  ${EndIf}
!macroend

!macro RemoveShortcuts
  !insertmacro RemoveOwnedLink "$DESKTOP\MySoft EGit.lnk" egit-gui
  !insertmacro RemoveOwnedLink "$DESKTOP\EGit.lnk" egit-gui
  !insertmacro RemoveOwnedLink "$SMPROGRAMS\MySoft EGit\EGit.lnk" egit-gui
  !insertmacro RemoveOwnedLink "$SMPROGRAMS\MySoft EGit\EGit Terminal.lnk" egit-tui
  !insertmacro RemoveOwnedLink "$SMPROGRAMS\EGit\EGit.lnk" egit-gui
  !insertmacro RemoveOwnedLink "$SMPROGRAMS\EGit\EGit Terminal.lnk" egit-tui
  RMDir "$SMPROGRAMS\MySoft EGit"
!macroend

Section "$(EgitMainTitle)" Main
  SectionIn RO
  SetShellVarContext current
  SetRegView 64
  SetOutPath "$INSTDIR"
  File "${DIST_DIR}\egit.exe"
  File "${DIST_DIR}\egit-gui.exe"
  File "${DIST_DIR}\egit-tui.exe"
  File "${DIST_DIR}\context-menu.ps1"
  SetOutPath "$INSTDIR\menu-icons"
  !insertmacro ForEachMenuCommand InstallMenuIcon
  SetOutPath "$INSTDIR"
  File "${DIST_DIR}\native.md"
  File "${DIST_DIR}\build.md"
  File "${DIST_DIR}\README.md"
  File "${DIST_DIR}\LICENSE"
  File "${DIST_DIR}\THIRD_PARTY_NOTICES.txt"
  !insertmacro RemoveShortcuts
  ClearErrors
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\EGit"
  ${IfNot} ${FileExists} "$SMPROGRAMS\EGit\EGit.lnk"
    CreateShortcut "$SMPROGRAMS\EGit\EGit.lnk" "$INSTDIR\egit-gui.exe"
  ${EndIf}
  ${IfNot} ${FileExists} "$SMPROGRAMS\EGit\EGit Terminal.lnk"
    CreateShortcut "$SMPROGRAMS\EGit\EGit Terminal.lnk" "$INSTDIR\egit-tui.exe" "" "$INSTDIR\egit-gui.exe"
  ${EndIf}
  WriteRegStr HKCU "${UNINSTALL}" "DisplayName" "EGit"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${UNINSTALL}" "DisplayIcon" "$INSTDIR\egit-gui.exe"
  WriteRegStr HKCU "${UNINSTALL}" "Publisher" "LunevNF"
  WriteRegStr HKCU "${UNINSTALL}" "URLInfoAbout" "https://t.me/LNF777"
  WriteRegStr HKCU "${UNINSTALL}" "HelpLink" "https://t.me/LNF777"
  WriteRegStr HKCU "${UNINSTALL}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTALL}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${UNINSTALL}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNINSTALL}" "NoModify" 1
  IfErrors 0 +2
    Abort "$(EgitRegisterFailed)"
  !insertmacro RemoveMenus
  WriteRegDWORD HKCU "${APPKEY}" "Menu" 0
  WriteRegDWORD HKCU "${APPKEY}" "Desktop" 0
SectionEnd

Section "$(EgitExplorerTitle)" Explorer
  ClearErrors
  !insertmacro AddMenu "*" "%1"
  !insertmacro AddMenu "Directory" "%1"
  !insertmacro AddMenu "Directory\Background" "%V"
  WriteRegDWORD HKCU "${APPKEY}" "Menu" 1
  IfErrors 0 +2
    Abort "$(EgitExplorerFailed)"
  ExecWait '"$INSTDIR\egit-gui.exe" --refresh-menu' $0
  ${If} ${Errors}
  ${OrIf} $0 != 0
    Abort "$(EgitExplorerFailed)"
  ${EndIf}
SectionEnd

Section "$(EgitDesktopTitle)" DesktopLink
  ClearErrors
  ${IfNot} ${FileExists} "$DESKTOP\EGit.lnk"
    CreateShortcut "$DESKTOP\EGit.lnk" "$INSTDIR\egit-gui.exe"
  ${EndIf}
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

!macro RejectRedirect Path
  System::Call 'kernel32::GetFileAttributesW(w "${Path}") i .r4'
  ${If} $4 != -1
    IntOp $4 $4 & 0x400
    ${If} $4 != 0
      MessageBox MB_OK|MB_ICONSTOP "$(EgitUnsafeFolder)" /SD IDOK
      Abort
    ${EndIf}
  ${EndIf}
!macroend

!macro CheckFolders
  ${If} $INSTDIR == "${LEGACY}"
    !insertmacro RejectRedirect "$LOCALAPPDATA\Programs\MySoft"
  ${EndIf}
  !insertmacro RejectRedirect "$INSTDIR"
  !insertmacro RejectRedirect "$INSTDIR\menu-icons"
!macroend

Function .onInit
  !insertmacro ReadLanguage
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "$(EgitWindows64)" /SD IDOK
    Abort
  ${EndIf}
  SetRegView 64
  ; Never use arbitrary registry or command-line paths as install destinations.
  ReadRegStr $0 HKCU "${UNINSTALL}" "InstallLocation"
  StrCpy $INSTDIR "${BASE}"
  ${If} $0 == "${LEGACY}"
    StrCpy $INSTDIR "${LEGACY}"
  ${ElseIf} $0 != ""
  ${AndIf} $0 != "${BASE}"
    MessageBox MB_OK|MB_ICONSTOP "$(EgitUnsafeFolder)" /SD IDOK
    Abort
  ${EndIf}
  !insertmacro CheckFolders
  ${If} $0 == ""
  ${AndIf} ${FileExists} "$INSTDIR\*.*"
    MessageBox MB_OK|MB_ICONSTOP "$(EgitUnsafeFolder)" /SD IDOK
    Abort
  ${EndIf}
  ClearErrors
  ReadRegDWORD $0 HKCU "${APPKEY}" "Menu"
  ${IfNot} ${Errors}
  ${AndIf} $0 == 0
    !insertmacro UnselectSection ${Explorer}
  ${EndIf}
  ClearErrors
  ReadRegDWORD $0 HKCU "${APPKEY}" "Desktop"
  ${IfNot} ${Errors}
  ${AndIf} $0 == 0
    !insertmacro UnselectSection ${DesktopLink}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetShellVarContext current
  SetRegView 64
  ReadRegStr $0 HKCU "${UNINSTALL}" "InstallLocation"
  ${If} $INSTDIR != "${BASE}"
  ${AndIf} $INSTDIR != "${LEGACY}"
    Abort "$(EgitUninstallFolder)"
  ${EndIf}
  ${If} $INSTDIR != $0
    Abort "$(EgitUninstallFolder)"
  ${EndIf}
  !insertmacro CheckFolders
  ClearErrors
  Delete "$INSTDIR\egit.exe"
  Delete "$INSTDIR\egit-gui.exe"
  Delete "$INSTDIR\egit-tui.exe"
  IfErrors 0 +2
    Abort "$(EgitCloseApp)"
  !insertmacro RemoveMenus
  !insertmacro RemoveShortcuts
  RMDir "$SMPROGRAMS\EGit"
  DeleteRegKey HKCU "${APPKEY}"
  DeleteRegKey HKCU "${UNINSTALL}"
  Delete "$INSTDIR\context-menu.ps1"
  !insertmacro ForEachMenuCommand DeleteMenuIcon
  RMDir "$INSTDIR\menu-icons"
  Delete "$INSTDIR\native.md"
  Delete "$INSTDIR\build.md"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
