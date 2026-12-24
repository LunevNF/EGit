[English](#english) | [Русский](#russian)

<a id="english"></a>

# Portable EGit builds

Packaging needs Python 3.11 or newer and the Cargo registry archives. The build verifies the locked archives and includes THIRD_PARTY_NOTICES.txt in each package.

The archive includes the `egit` CLI, `egit-gui`, `egit-tui`, README and two guides. Git is detected automatically. Use the settings to choose a custom executable. The GUI uses the system WebView. Developer builds are unsigned. There is no automatic updater.

Build installers separately. Windows uses `pwsh -File scripts/package.ps1 -Installer` with NSIS. On Linux, run `scripts/linux-deb.sh --from-portable` after building the archive. Run `scripts/macos-installer.sh` on a Mac. Signing requires your own Windows code-signing certificate or a pair of Developer ID certificates for the macOS app and installer.

## Forgejo profile at build time

GitHub.com and GitLab.com have built-in public client IDs. To include a default Forgejo profile, set both environment variables **before starting Cargo**. The `option_env!` calls in `crates/core/src/oauth/profile.rs` read them at compile time. In PowerShell or a POSIX shell, set them in the same session that runs the build script.

| Variable | Value |
|---|---|
| `EGIT_DEFAULT_FORGEJO_URL` | HTTPS web base URL including any installation prefix, without `/api/v1` or a trailing slash |
| `EGIT_DEFAULT_FORGEJO_CLIENT_ID` | Public client ID registered on that server with the exact callback `http://127.0.0.1:48127/callback` |

In Forgejo Actions, add repository variables with these names under Variables. The `package` job in `portable.yml` passes them to all selected runners through `vars`. If empty, users configure the server and client ID in Accounts. A separate `scripts/linux.Dockerfile` build does not inherit these host variables automatically.

Both values are visible in the resulting binaries. Leave them empty when publishing a build for a private server. Never include a client secret, user token or credentials. To change the profile after installation, see [connection settings](native.md#hosting-services).

## Build locally

Install Git, stable Rust with Cargo and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS. Run commands at the project root using the native target. Leave `build.target` and `CARGO_BUILD_TARGET` unset.

| Platform | Requirements | Command |
|---|---|---|
| Windows | Rust MSVC, Visual Studio Build Tools with C++ and Windows SDK, WebView2, PowerShell 5.1+ | `.\scripts\package.ps1` |
| macOS | Xcode Command Line Tools and system WebKit | `sh scripts/package.sh` |
| Linux | C/C++, pkg-config, development files for OpenSSL, D-Bus, GTK 3 and WebKitGTK 4.1 | `sh scripts/package.sh` |

The script builds the workspace with `--release --locked` and prints the archive SHA-256. Output goes in `dist/EGit-<Rust host>/` and an adjacent ZIP on Windows or tar.gz on Unix. The target matches `host` in `rustc -vV`. The package uses an explicit file list. Building does not install software, modify the registry or call a release API. Run `cargo test --workspace --locked` locally.

Extract the archive into its own directory and run `egit-gui` or `egit-tui`. Linux needs compatible libc and system libraries. The portable macOS archive contains plain binaries without an app bundle or notarization. On Windows, run `.\context-menu.ps1 -WhatIf` from the extracted directory to preview File Explorer integration and `.\context-menu.ps1` to enable it. Run `.\context-menu.ps1 -Remove` before moving or deleting the directory.

## GNOME Files and Finder menus

Select a single local file or directory. Discovery and initialization require a directory. Initialization opens a wizard and waits for confirmation before running `git init`. Both adapters run EGit from the extracted archive.

### Linux Nautilus

From the permanent binary directory run `sh nautilus.sh install` without sudo. It creates an EGit submenu in `$XDG_DATA_HOME/nautilus/scripts` or `~/.local/share/nautilus/scripts` and refuses to overwrite an existing EGit directory. In Files, right-click the item and choose Scripts, then EGit. Restart Files if needed. The two terminal actions require `gnome-terminal` or `x-terminal-emulator`. Error notifications use `notify-send` when available.

Before upgrading, moving or deleting the binaries, run `sh nautilus.sh remove` from the old directory. Removal checks the source path and verifies that the installed scripts match the supplied copies. Inspect and remove modified scripts manually.

### macOS Finder

1. Extract the archive, for example to `~/Applications/EGit`. In Automator create a [Quick Action](https://support.apple.com/guide/automator/create-workflows-aut7cac58839/mac) that receives files or folders from Finder. For the last two actions below, accept folders only.
2. Add Run Shell Script, select `/bin/sh` and pass input as arguments. Paste the following command and adjust the path if needed. Keep the quotes.
3. Save as “EGit - History and comparison”. Duplicate for other actions with the corresponding flag.
4. Open Quick Actions in the Finder context menu. The TUI starts in Terminal via AppleScript. macOS may ask permission to control Terminal. Disable actions in Finder extension settings. Workflow files live in `~/Library/Services`.

```sh
/bin/sh "$HOME/Applications/EGit/finder.sh" --history "$@"
```

| Action | finder.sh flag |
|---|---|
| Changes | `--changes` |
| History and comparison | `--history` |
| Open in terminal | `--tui` |
| Terminal graph | `--graph` |
| Find nested repositories | `--projects` |
| Create repository | `--new` |

## Build multiple platforms in Forgejo

`.forgejo/workflows/portable.yml` uses [manual workflow_dispatch](https://forgejo.org/docs/latest/user/actions/reference/#onworkflow_dispatch) only. Pushes and pull requests do not start a build.

1. Enable Actions on isolated runners labeled `windows`, `linux` and optionally `macos`. Use clean workspaces, the native build stack and Node.js for JavaScript Actions. Windows requires `pwsh` and NSIS 3. Install the [Linux build dependencies](linux.md#build-on-debian-12), including `libdbus-1-dev`. The Linux runner also needs Bash 4+, jq, curl, cmp and sha256sum. Allow access to code.forgejo.org, github.com and Cargo dependencies. Check [Forgejo artifact compatibility](https://forgejo.org/docs/latest/user/actions/advanced-features/#artifacts).
2. In Actions, open EGit portable and run `build-only`. The default `windows-linux` selection builds both systems. Choose `all` to include macOS. Runners verify the same SHA and a clean checkout, run UI and core tests and attach artifacts. Every selected job must succeed before publishing.
3. Restrict permission to edit or start the workflow. Verify the runners and Action versions. Configure `EGIT_RELEASE_TOKEN` with write access only to the target repository. Use HTTPS. Only the publish step receives the secret. Keep it away from untrusted workflows.
4. Choose `publish-preview` on the reviewed `dev` branch. Enter the full 40-character commit SHA in `source_sha` and run the workflow. A SHA mismatch or a publish request from another branch fails. Use `build-only` on other branches.

Publishing creates a draft tagged `preview-<first 12 SHA characters>` and uploads the selected archives, EXE and DEB installers, PKG for `all`, `SOURCE_SHA` and `SHA256SUMS`. It downloads every file for byte-by-byte verification before making the preview visible. Existing tags cannot be reused automatically. On failure inspect the tag, draft and attachments manually. Never publish an incomplete set. Checksums verify content but do not establish authorship. Signing and stable releases are separate steps.

<a id="russian"></a>

# Переносимая сборка EGit

Для упаковки требуются Python 3.11 или новее и архивы реестра Cargo. Сборка проверяет архивы из Cargo.lock и включает THIRD_PARTY_NOTICES.txt в каждый пакет.

Архив содержит консольную команду `egit`, графический клиент `egit-gui`, терминальный клиент `egit-tui`, README и два руководства. EGit находит установленный Git автоматически. Для нестандартной установки выберите файл в настройках. GUI использует системный WebView. Сборка для разработчиков не подписана. Установщики создаются отдельно. Windows использует pwsh -File scripts/package.ps1 -Installer и NSIS, Linux — scripts/linux-deb.sh --from-portable после сборки архива, macOS — scripts/macos-installer.sh на Mac. Для подписи нужны собственный сертификат Windows и пара Developer ID для приложения и установщика macOS. Автообновления пока нет.

## Профиль Forgejo при сборке

GitHub.com и GitLab.com используют встроенные публичные Client ID. Для поставки с готовым профилем Forgejo задайте две переменные окружения **перед запуском Cargo**. Значения читает option_env! в crates/core/src/oauth/profile.rs. В локальных PowerShell и POSIX-оболочках задавайте их в том же сеансе, где запускаете сценарий сборки.

| Переменная | Значение |
|---|---|
| `EGIT_DEFAULT_FORGEJO_URL` | HTTPS-адрес веб-интерфейса с префиксом установки, без /api/v1 и завершающего слеша |
| `EGIT_DEFAULT_FORGEJO_CLIENT_ID` | Открытый Client ID публичного OAuth-приложения на этом сервере с адресом возврата `http://127.0.0.1:48127/callback` |

В Forgejo Actions задайте одноимённые переменные репозитория в Variables. В portable.yml задание package передаёт их всем выбранным раннерам через vars. При пустых переменных пользователь задаёт сервер и Client ID в «Аккаунтах». В отдельную сборку через scripts/linux.Dockerfile окружение хоста автоматически не попадает.

Оба значения видны в собранных программах. Для публичной поставки с закрытым сервером оставьте переменные пустыми. Не передавайте сюда секрет клиента, токен пользователя или учётные данные. Для смены профиля уже установленной программы используйте [настройки подключения](native.md#серверы).

## Собрать на своей машине

Нужны Git, стабильная версия Rust с Cargo и [системные зависимости Tauri 2](https://v2.tauri.app/start/prerequisites/) для выбранной ОС. Запускайте из корня проекта в нативном окружении без переопределения `build.target` и `CARGO_BUILD_TARGET`.

| Платформа | Подготовка | Команда |
| --- | --- | --- |
| Windows | Rust MSVC, Visual Studio Build Tools с C++ и Windows SDK, WebView2, PowerShell 5.1+ | `.\scripts\package.ps1` |
| macOS | Xcode Command Line Tools, системный WebKit | `sh scripts/package.sh` |
| Linux | C/C++, pkg-config, заголовки OpenSSL, GTK 3 и WebKitGTK 4.1 | `sh scripts/package.sh` |

Скрипт собирает рабочее пространство с `--release --locked` и выводит SHA-256 архива. Результат находится в `dist/EGit-<платформа Rust>/` и рядом в ZIP для Windows либо tar.gz для Unix. Платформа совпадает с полем `host` из `rustc -vV`. Список упакованных файлов явный. Запуск не устанавливает программы, не меняет реестр и не обращается к API релизов. Для локального прогона тестов выполните `cargo test --workspace --locked`.

Распакуйте архив в отдельную папку, запустите `egit-gui` или `egit-tui`. Для Linux требуется совместимая версия libc и системных библиотек. Для macOS поставляются исполняемые файлы без .app и нотариализации. На Windows из папки распакованного архива можно отдельно включить меню Проводника командой `.\context-menu.ps1`. Предварительный просмотр действий выполняет `.\context-menu.ps1 -WhatIf`. Перед переносом или удалением папки снимите регистрацию командой `.\context-menu.ps1 -Remove`.

## Меню GNOME Files и Finder

Команды предназначены для одного локального файла или папки. Для поиска репозиториев и инициализации выберите папку. Инициализация открывает мастер. Пункт меню сам по себе не запускает `git init`. Оба адаптера запускают EGit из каталога распакованного архива.

### Linux, Nautilus

Из постоянной папки с бинарниками выполните `sh nautilus.sh install` без sudo. Скрипт создаёт подменю `EGit` в пользовательском каталоге сценариев Nautilus по пути `$XDG_DATA_HOME/nautilus/scripts` или `~/.local/share/nautilus/scripts`. Существующую папку EGit установщик не перезаписывает. Откройте в Files контекстное меню объекта -> Сценарии -> EGit. Если меню не обновилось, перезапустите Files. Для двух терминальных действий нужен `gnome-terminal` или `x-terminal-emulator`. Для всплывающих сообщений об ошибках используется `notify-send` при наличии.

Перед обновлением, переносом или удалением бинарников выполните из старой папки `sh nautilus.sh remove`. Удаление проверяет исходный путь и совпадение сценариев с поставленной версией. Если файлы редактировались, просмотр и удаление этих сценариев остаются за пользователем.

### macOS, Finder

1. Распакуйте сборку, например в `~/Applications/EGit`. В Automator создайте [быстрое действие](https://support.apple.com/guide/automator/create-workflows-aut7cac58839/mac). Укажите получение файлов или папок из Finder. Для последних двух команд выберите только папки.
2. Добавьте действие «Запустить shell-скрипт» с оболочкой `/bin/sh` и передачей входа как аргументов. Вставьте строку ниже. При другом пути скорректируйте его с сохранением кавычек.
3. Сохраните под именем «EGit - История и сравнение». Для остальных команд создайте копии, меняя флаг согласно таблице.
4. В Finder откройте контекстное меню -> Быстрые действия. Для TUI используется Terminal через AppleScript. macOS может запросить разрешение на управление Terminal. Отключить ненужные действия можно в системных настройках расширений Finder, файлы действий хранятся в `~/Library/Services`.

```sh
/bin/sh "$HOME/Applications/EGit/finder.sh" --history "$@"
```

| Действие | Флаг finder.sh |
| --- | --- |
| Изменения | `--changes` |
| История и сравнение | `--history` |
| Открыть в терминале | `--tui` |
| Граф в терминале | `--graph` |
| Найти вложенные репозитории | `--projects` |
| Создать репозиторий... | `--new` |

## Сборка нескольких платформ в Forgejo

Файл `.forgejo/workflows/portable.yml` использует только [ручной запуск workflow_dispatch](https://forgejo.org/docs/latest/user/actions/reference/#onworkflow_dispatch). Push и открытие PR не запускают сборку.

1. Включите Actions и выделите изолированные раннеры с метками `windows`, `linux` и при необходимости `macos`, чистыми рабочими папками, установленным стеком сборки и Node.js для JavaScript Actions. Для Windows нужны `pwsh` и NSIS 3. Для Linux установите [зависимости сборки](linux.md), включая libdbus-1-dev. Раннер Linux дополнительно использует Bash 4+, jq, curl, cmp и sha256sum. Нужен доступ к code.forgejo.org, github.com и зависимостям Cargo. Совместимость передачи артефактов описана в [руководстве Forgejo](https://forgejo.org/docs/latest/user/actions/advanced-features/#artifacts).
2. Откройте Actions -> EGit portable. Оставьте `build-only` и запустите задачу. Набор `windows-linux` собирает Windows и Linux. Для добавления macOS выберите `all`. Все выбранные раннеры проверяют один SHA и чистоту исходников, выполняют тесты интерфейсов и ядра и прикрепляют файлы к запуску. Отсутствие хотя бы одного успешного задания блокирует публикацию.
3. Для публикации предварительной версии ограничьте доступ к запуску и изменению workflow, проверьте доверие к раннерам и используемым версиям Actions. Настройте секрет `EGIT_RELEASE_TOKEN` с правом записи только в целевой репозиторий. Используйте HTTPS. Секрет передаётся только в шаг публикации. Не выдавайте его недоверенным workflow.
4. На проверенной ветке `dev` выберите `publish-preview`, укажите в `source_sha` полный 40-символьный SHA этого коммита и запустите workflow. При несовпадении SHA публикация остановится. Для других веток выбирайте build-only. Запрос публикации вне dev завершится ошибкой.

Публикация создаёт черновик `preview-<12 знаков SHA>`, загружает архивы выбранных платформ и установщики EXE и DEB (также PKG для `all`), `SOURCE_SHA` и `SHA256SUMS`, скачивает каждый файл для побайтовой сверки и только затем открывает предварительный релиз. Повторно использовать существующий тег автоматически нельзя. При сбое проверьте тег, черновик и вложения вручную. Не публикуйте неполный набор. Контрольные суммы помогают сверить файлы, но не подтверждают автора сборки. Подписание и стабильный канал остаются отдельным этапом поставки.
