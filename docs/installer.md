[English](#english) | [Русский](#russian)

<a id="english"></a>

# EGit installers for Windows x64 and macOS

## Install on Windows

Run `EGit-<version>-windows-x64-setup.exe`. Setup installs for the current user under `%LOCALAPPDATA%\Programs\EGit`. Install Git and WebView2 first. Close any running EGit windows before upgrading.

Setup adds EGit and EGit Terminal to the Start menu. Both optional components are selected on first install. Upgrades keep the existing location and choices. The publisher is [LunevNF](https://t.me/LNF777).

- File Explorer commands add an EGit submenu for files, folders and the background of an open folder. On Windows 11 check Show more options. Right-click a folder to set it as a project root or remove its existing mark. Right-click the background inside the folder to toggle the mark. The command updates the shared EGit profile without creating files in the project.
- The desktop shortcut starts the GUI.

Reinstalling restores the previous component choices. Clear a checkbox and finish setup to remove that component. To uninstall, select EGit in Installed apps and choose Uninstall. Setup removes known application files, shortcuts and its own registrations. It keeps repositories, the user cache and menus you manually redirected to another copy of EGit.

## Build the Windows installer

Install the [build prerequisites](build.md#build-locally) and NSIS 3 with MUI2. The script searches PATH, the Tauri cache and standard NSIS directories for `makensis.exe`. Override the location with `EGIT_MAKENSIS` or the `-MakeNSIS` parameter of `installer.ps1`.

~~~powershell
# Build the portable package and installer from the repository root
.\scripts\package.ps1 -Installer

# Repackage an existing dist\EGit-x86_64-pc-windows-msvc directory
.\scripts\installer.ps1
~~~

Setup reads the version from `crates/gui/tauri.conf.json`. Keep it in sync with `Cargo.toml` for releases. Both the installer and ZIP go in `dist`. The script prints SHA-256 checksums and leaves the build machine without an installation.

## Sign Windows binaries

For Authenticode signing, install SignTool from the Windows SDK and use your own valid code-signing certificate with an accessible private key in `Cert:\CurrentUser\My`. Set `EGIT_SIGN_THUMBPRINT` before building. Use the 40 hexadecimal digits of the SHA-1 thumbprint without spaces. The thumbprint identifies the certificate. Both the signature and the RFC 3161 timestamp from `timestamp.digicert.com` use SHA-256.

The script signs copies of all three programs for the installer, the embedded uninstaller and the final setup executable. A signing error stops the build. Without a thumbprint the result is an unsigned preview. The portable ZIP is built separately and remains unsigned. The script never installs certificates or picks a signing identity automatically.

## Check without installing

~~~powershell
$setup = '.\dist\EGit-0.1.0-windows-x64-setup.exe'
Get-AuthenticodeSignature -LiteralPath $setup
& 'C:\Program Files\7-Zip\7z.exe' t $setup
~~~

For acceptance testing, use a clean Windows profile. Run setup twice with different component choices. Test shortcuts, file history, folder search and uninstall. Verify that every original project is still present.

## Install on macOS

The `EGit-<version>-<architecture>-apple-darwin.pkg` package installs `/Applications/EGit.app`. Launch the GUI from Finder. The `egit` and `egit-tui` binaries live in `/Applications/EGit.app/Contents/MacOS`. System PATH stays unchanged. macOS may ask permission to control Terminal when switching from the GUI. For Finder Quick Actions, follow the [Automator instructions](build.md#macos-finder) using `/Applications/EGit.app/Contents/Resources/finder.sh`.

### Build on a macOS runner

Use macOS 12 or later, Xcode with build tools, Git and stable Rust. Each runner builds for its Rust host architecture. For both architectures, run separate jobs on Intel and Apple Silicon.

~~~sh
cargo test --workspace --locked
sh scripts/package.sh
sh scripts/macos-installer.sh
~~~

The last command checks binary architectures and package contents. It creates `EGit.app` and `EGit-*.pkg` in `dist`. Keep the PKG for delivery to users. Previous local builds and intermediate files are under `.work/macos.*`.

### Signing and notarization

Without the following variables the build stays local, unsigned by Developer ID and unsubmitted to Apple. For a [signed release](https://developer.apple.com/documentation/security/packaging-mac-software-for-distribution), set both variables in a protected macOS runner environment. Use the full certificate names from the same team in the available keychain.

- `EGIT_MAC_APP_IDENTITY` selects `Developer ID Application: NAME (TEAMID)` for the app and nested binaries.
- `EGIT_MAC_INSTALLER_IDENTITY` selects `Developer ID Installer: NAME (TEAMID)` for the package.

Only setting `EGIT_MAC_NOTARY_PROFILE` explicitly submits the signed PKG to Apple using `notarytool`. Supply a previously configured keychain profile name. Never pass a password or key material here. The script waits for `Accepted`, staples the ticket to the PKG and checks it with `stapler` and `spctl`. The standalone app in `dist` is not notarized separately. See [Apple's notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow).

For acceptance testing, install the package on a separate Mac, launch both interfaces, switch from GUI to Terminal and run Finder actions. A script syntax check alone cannot verify these workflows.

<a id="russian"></a>

# Установщики EGit для Windows x64 и macOS

## Установка в Windows

Запустите `EGit-<версия>-windows-x64-setup.exe`. Установщик работает от имени текущего пользователя и помещает программы в `%LOCALAPPDATA%\Programs\EGit`. Понадобятся Git и WebView2. Если в меню «Пуск» уже есть версия EGit, закройте её окна перед обновлением.

В меню «Пуск» появятся EGit и EGit Terminal. При первой установке оба дополнительных компонента отмечены. Обновление сохраняет прежний путь и выбор компонентов. Издатель программы [LunevNF](https://t.me/LNF777).

- «Команды EGit в Проводнике» добавляет подменю в контекстное меню файлов, папок и свободного места в папке. В Windows 11 оно может находиться в разделе «Показать дополнительные параметры». Щёлкните по папке правой кнопкой, чтобы назначить её корнем проекта или снять метку. При щелчке по свободному месту внутри папки выберите «Переключить метку корня проекта». Метка хранится в общем профиле EGit, файлы в проекте не создаются.
- «Ярлык на рабочем столе» открывает графический клиент.

При повторной установке отмечены опции предыдущей установки. Чтобы убрать компонент, снимите флажок и завершите установку. Для полного удаления откройте «Установленные приложения» -> EGit -> «Удалить». Удаляются известные файлы программы, ярлыки и привязки установщика. Репозитории и пользовательский кэш не очищаются. Меню, вручную перенаправленное на другую копию EGit, сохраняется.

## Сборка

Нужны зависимости из [руководства сборки](build.md) и NSIS 3 с MUI2. Сценарий ищет `makensis.exe` в PATH, кэше Tauri и стандартных папках NSIS. Путь можно указать через `EGIT_MAKENSIS` или параметр `-MakeNSIS` сценария `installer.ps1`.

~~~powershell
# Из корня репозитория. Переносимый пакет, затем установщик
.\scripts\package.ps1 -Installer

# Только переупаковка готовой папки dist\EGit-x86_64-pc-windows-msvc
.\scripts\installer.ps1
~~~

Версия берётся из `crates/gui/tauri.conf.json`. Установщик и ZIP находятся в `dist`. При подготовке выпуска обновите версию согласованно с Cargo.toml. Скрипт выводит SHA-256 и не устанавливает клиент на компьютере сборки.

## Authenticode

Для подписанной сборки нужен SignTool из Windows SDK и собственный действующий сертификат подписи кода с доступным закрытым ключом в `Cert:\CurrentUser\My`. Задайте перед сборкой переменную `EGIT_SIGN_THUMBPRINT` с отпечатком SHA-1 из 40 шестнадцатеричных символов без пробелов. Отпечаток только выбирает сертификат. Подпись и метка времени RFC 3161 используют SHA-256. Сервер меток времени — timestamp.digicert.com.

После выбора сертификата подписываются копии трёх программ для установщика, встроенная программа удаления и готовый EXE установки. При ошибке подписи сборка останавливается. Без указанного отпечатка создаётся неподписанная предварительная версия. Переносимый ZIP собирается отдельно и не подписывается этой командой. Скрипт не устанавливает сертификаты и не выбирает личность подписанта автоматически.

## Проверка без установки

~~~powershell
$setup = '.\dist\EGit-0.1.0-windows-x64-setup.exe'
Get-AuthenticodeSignature -LiteralPath $setup
& 'C:\Program Files\7-Zip\7z.exe' t $setup
~~~

Для полной приёмки нужен чистый профиль Windows. Проверьте два запуска установщика с разным выбором компонентов, ярлыки, историю файла, поиск из папки и удаление. Убедитесь, что после удаления все исходные проекты на месте.

## Установка в macOS

Пакет `EGit-<версия>-<архитектура>-apple-darwin.pkg` устанавливает `/Applications/EGit.app`. Графический клиент открывается из Finder. Команды `egit` и `egit-tui` находятся в `/Applications/EGit.app/Contents/MacOS`. Системный PATH не изменяется. Для перехода из GUI в терминал macOS может запросить разрешение на управление Terminal. Для быстрых действий Finder используйте [инструкции Automator](build.md) с путём `/Applications/EGit.app/Contents/Resources/finder.sh`.

### Сборка на macOS runner

Нужны macOS 12 или новее, Xcode с инструментами сборки, Git и стабильный Rust. Каждая машина собирает пакет для архитектуры своего Rust host. Для двух архитектур запустите отдельные jobs на Intel и Apple Silicon.

~~~sh
cargo test --workspace --locked
sh scripts/package.sh
sh scripts/macos-installer.sh
~~~

Последняя команда проверяет архитектуру файлов и состав PKG. В `dist` появляются `EGit.app` и файл `EGit-*.pkg`. Для передачи пользователям сохраняйте PKG. Предыдущий локальный комплект и промежуточные файлы доступны в `.work/macos.*`.

### Подпись и нотарификация

Без переменных ниже создаётся локальный пакет без подписи Developer ID и отправки в Apple. Для [подписанного выпуска](https://developer.apple.com/documentation/security/packaging-mac-software-for-distribution) задайте обе переменные в защищённом окружении macOS runner. Используйте полные имена сертификатов одной команды из доступной связки ключей.

- `EGIT_MAC_APP_IDENTITY` — `Developer ID Application: … (TEAMID)` для приложения и вложенных программ.
- `EGIT_MAC_INSTALLER_IDENTITY` — `Developer ID Installer: … (TEAMID)` для PKG.

Только при явном задании `EGIT_MAC_NOTARY_PROFILE` скрипт отправляет подписанный PKG в Apple через `notarytool`. Укажите имя ранее настроенного профиля связки ключей, без пароля или содержимого ключа. Скрипт дожидается `Accepted`, прикрепляет подтверждение к PKG и проверяет результат через `stapler` и `spctl`. Отдельное приложение в `dist` не проходит самостоятельную нотарификацию. Подробнее см. [сценарии нотарификации Apple](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow).

Для приёмки установите пакет на отдельном Mac и проверьте запуск обеих оболочек, переключение GUI -> Terminal и выполнение действий Finder. Проверка синтаксиса скрипта сама по себе этих сценариев не подтверждает.
