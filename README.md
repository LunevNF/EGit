[English](#english) | [Русский](#russian)

<a id="english"></a>

<p align="center"><img src="crates/gui/icons/icon.png" width="82" alt="EGit"></p>
<h1 align="center">EGit</h1>
<p align="center"><strong>One project, many repositories. See what changed across all of them.</strong><br>
A Git client for Windows and Linux with a desktop interface and a standalone terminal.</p>

<p align="center">
  <a href="https://t.me/LNF777"><img src="docs/media/telegram.svg" height="42" alt="Telegram @LNF777"></a>
  <a href="https://github.com/LunevNF/EGit/releases"><img src="docs/media/windows.svg" height="42" alt="Windows x64 EXE / ZIP"></a>
  <a href="https://github.com/LunevNF/EGit/releases"><img src="docs/media/linux.svg" height="42" alt="Linux x64 DEB / tar.gz"></a>
  <a href="#support"><img src="docs/media/support.svg" height="42" alt="Support EGit with USDT"></a>
</p>

<p align="center">Developer and publisher <a href="https://github.com/LunevNF">LunevNF</a> | <a href="https://t.me/LNF777">Telegram @LNF777</a><br><em>Made with care in Russia</em></p>

<p align="center"><a href="#gallery">Gallery</a> | <a href="#install-and-start">Install</a> | <a href="#explorer">File Explorer</a> | <a href="#support">Donate</a> | <a href="#russian">Русский</a></p>

[![Commit graph and history with sample data](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/history-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/history.jpg)

## Start with a folder

Open the folder that holds your projects and choose **Find nested**. If two projects both contain a repository called `backend`, the tree keeps them under their respective parents. Mark a folder as a **project root** to work with its repositories together. This mark lives in EGit and leaves files on disk untouched.

| What you want to do | Where to start |
|---|---|
| Find the right working copy | Search by name, path or branch with `Ctrl+K`. Star a repository or a whole folder, then open **Favorites**. |
| Check a project before pulling | Filter by changed files, incoming commits or outgoing commits. The last known status appears while EGit checks local copies. Use **Fetch** for fresh remote data. |
| Update several repositories | Check the rows, choose Fetch, Pull or Push and review the branches. Pull requires a clean fast-forward. Check each result. Stopping the queue leaves completed operations in place. |
| Inspect a single repository | One click opens its history. The first row takes you to any uncommitted changes. Pick A and B to compare revisions without switching branches. |

<a id="gallery"></a>

## Gallery

Commit times use your local time zone and include seconds. The screenshots and GIFs are regenerated from each release using sample data.

[18 screenshots](docs/media/README.md) | [Animated tour](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/tour.gif) | [Project tree](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/projects.jpg) | [Branches](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/branches.jpg) | [File menu](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/menu.jpg) | [Portrait layout](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/portrait.jpg)

[![Built-in console with sample data](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/console-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/console.jpg)

## Install and start

[Download the latest release](https://github.com/LunevNF/EGit/releases/latest) and install Git. Choose one package for your system. The Tags page contains source archives.

| Platform | Package | How to start |
|---|---|---|
| Windows x64 | EXE installer or portable ZIP | Start EGit or extract the whole ZIP and run `egit-gui.exe`. The desktop window uses WebView2. |
| Debian or Ubuntu x64 | `egit_*.deb` | Install the desktop package for the GUI, console and command line. |
| Linux x64 over SSH | `egit-terminal_*.deb` | Run `egit-tui /path/to/repository` without a graphical desktop or WebKitGTK. |
| Other Linux x64 systems | Portable tar.gz | Check [system dependencies](docs/linux.md) before extracting. |

The builds are unsigned. Compare the package hash with `SHA256SUMS`. Avoid version 0.1.4 on working copies because it can lose staged changes or ignored files. [Windows setup](docs/installer.md) | [Linux installation](docs/linux-install.md)

## Review and commit

History loads 300 commits at a time as you scroll. The counter shows how many are loaded out of the total. Search and column sorting cover the entire history. Click **Graph** to restore Git date order and branch connections.

**Author profiles.** Git applies `.mailmap` first. In Settings, open **Author profiles**, choose the primary identity and select the other email addresses. To unlink an address, clear its checkbox and save. Profiles apply to all repositories on this device by default. Choose **This repository** for a local override. Commit details show the original email. Hover over the author to see linked addresses. EGit checks for a photo for the original address before trying linked addresses. Search also matches the original name and email.

**Author photos.** The desktop app and built-in console look up visible authors by commit SHA on GitHub, GitLab or Forgejo. If no photo is available, EGit sends a SHA-256 hash of the author’s email to Gravatar by default, including for private repositories. Turn off **Gravatar** in settings to skip that request. Photos are cached on disk for seven days. When you view an author again after that, EGit refreshes the photo in the background and keeps the previous one available offline. Without a photo, you see initials.

In Projects, sort within folders by name, hosting provider, branch, changes, incoming or outgoing commits, or recent activity.

1. Open **Uncommitted changes** above the graph. Choose a file to see its diff. Switch between a folder tree and a flat list with paths.
2. **In the GUI, checkboxes select files.** Use Ctrl+A, Ctrl+click or Shift+click. Right-click the selection or open the three-dot menu. Choose **Stage** or **Unstage** to update the index immediately. A check mark beside the line counts identifies the staged version. Discard restores only the listed tracked changes from the index. A file with both staged and newer local edits appears twice. Only the indexed version goes into the commit. Review the entire index, including changes staged outside EGit. Pro mode also supports individual hunks.
3. Right-click a file in **Changes** to open an external editor, copy the path, stage or unstage it, discard unstaged edits or delete the file. The menu depends on its status. Discard restores the indexed version. Deletion offers recovery from the Git directory under `egit-trash`.
4. Enter a message, review the files and commit. Check the outgoing count, branch and destination before pushing.

The graphical diff remembers side-by-side or inline view, wrapping, focus mode and text zoom. The initial scale is 80%. Use `F` for focus mode, `Esc` to leave it, `F7` and `Shift+F7` for hunks, and `Alt+Down` and `Alt+Up` for files. Compact history uses 22 px rows. Choose the original density in Settings.

### Editing a published commit

[Edit commit](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/edit.jpg) changes the message, author and email. Only the tip of the current branch can also include staged changes. The selected commit must be among the last 300 first-parent commits. The range through HEAD must be linear and unsigned. Active merges, rebases and signing requirements can block editing.

Saving changes the SHA of the edited commit and its descendants. EGit keeps the previous tip under `refs/egit/undo/`. Publishing is a separate confirmation and sends the entire branch, including local commits. Coordinate with collaborators first. EGit checks the expected upstream SHA with `--force-with-lease`. If it changed, inspect the remote history before proceeding.

## Desktop, console and terminal

The GUI, built-in console, standalone terminal and CLI share a Rust core. The **TUI** button switches the current window to the console layout. Use `egit-tui` for an independent terminal session. The desktop layouts adapt to portrait windows and remember the last window position and size.

| Task | EGit window | Standalone terminal |
|---|---|---|
| Find a project | Ctrl+K and search by path or branch | `/` and search terms |
| Pick a theme | Top-right button or Ctrl+K and “Theme”. The GUI has 25 themes and the console has 24. | F7 opens all 24 themes. Use arrows or a number, Enter to apply and Esc to cancel. T cycles themes. |
| Set the default for files and folders | `Ctrl+,` or “Settings” | F6 |
| Compare any two commits | History, mark A and B, then compare. Enter two full SHAs for older revisions. | A and B, X to swap, D for two SHAs, M for a merge parent |
| Stage and commit | Select files and click Stage, or stage a text hunk in Pro | Space for a file, `[` and `]` to select a hunk, U to stage or unstage, C to commit |
| Create a local repository | “Init Git” in a directory without Git | Open the directory, press I and enter the initial branch |
| Cherry-pick or prepare a release | History, branches and Git Flow | G opens Git commands |
| Open PRs, MRs, checks and releases | “Server” | S opens hosting commands |

The interface follows the system language and falls back to English. Choose English, Russian, Simplified Chinese, German, French, Arabic or Spanish in Settings. Use F9 on the standalone terminal home screen. Repository content and server messages keep their original language.

## Branches, reviews and releases

Use the merge preview before integrating branches, inspect the predicted conflicts and resolve individual files in the [conflict editor](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/conflicts.jpg). For Git Flow, create `develop` from `main` first. Finishing a release merges locally and creates a tag. Push the branches and tag before publishing.

## Connect a hosting account

In either window view press Ctrl+K and open “Accounts”. In `egit-tui` press S and choose `login`. Choose GitHub, GitLab or Forgejo, check the permissions and confirm in your browser. Enter the GitHub device code only on GitHub. Run these commands in the CLI.

~~~sh
egit hosting github _ login
egit hosting github _ whoami
~~~

GitHub.com and GitLab.com have built-in public client IDs. For your own server provide its HTTPS address and public client ID. OAuth authorizes the REST API for reviews and releases. Configure SSH or a Git credential helper separately for clone, fetch and push. See [profiles and logout](docs/native.md#hosting-services), [Forgejo build settings](docs/build.md#forgejo-profile-at-build-time) and [provider support](docs/hosting.md).

Use the [server view](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/server.jpg) for pull requests, merge requests, checks and releases. Keep API profiles, Git transport credentials and commit author identity separate. See the [client guide](docs/native.md) for rebase, review and optional AI assistance.

<a id="explorer"></a>

## EGit in File Explorer

Windows setup selects the Explorer menu and desktop shortcut by default on first install. Right-click a file, folder or folder background and open EGit. On Windows 11, first check Show more options.

[![Diagram of the file and folder submenus in Explorer](docs/media/explorer.svg)](docs/shell.md)

- **Folder**. Find nested repositories, create a repository or list projects with changes. **Set as project root** becomes **Remove project root mark** for a marked folder.
- **Folder background**. Right-click empty space and choose **Toggle project root mark** to change the current folder's status.
- **File**. Inspect line authors, compare with HEAD, stage or unstage the file.

Choose the default interface in Settings (`Ctrl+,`). **Use GUI once** and **Use EGit console once** override that choice for one launch. **Open in terminal** starts the standalone terminal.

<a id="support"></a>

## Support EGit

**Enjoying EGit? You can support the developer with a donation :)**

**USDT on Ethereum (ERC-20)**. Copy the address or scan the QR code. It contains only the address. Select and verify the asset and network in your wallet before sending.

```text
0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31
```

<img src="docs/media/usdt-erc20.png" width="174" alt="USDT ERC-20 QR">

## Source and contributions

EGit is free for personal and business use under its [own license](LICENSE). You can inspect the code, modify it internally and submit changes to the official repository. The license prohibits selling EGit, charging for access and redistributing unofficial builds, including free copies. Preserve the original author and publisher credits, contacts and donation details in all copies, including forks. See section 4.1.

[Official repository](https://github.com/LunevNF/EGit) | [Releases](https://github.com/LunevNF/EGit/releases) | [License](LICENSE) | [Contributing](CONTRIBUTING.md) | [Security](SECURITY.md)

## Build from source

Install Rust, Git and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). From the repository root run the command for your client.

~~~sh
cargo run --locked -p egit-gui -- . --projects
cargo run --locked -p egit-tui -- .
cargo run --locked --bin egit -- status .
cargo test --workspace --locked
~~~

Pull requests merged into `main` trigger [Windows and Linux builds](.github/workflows/release.yml). Changes limited to README.md and `docs/media/` skip publication. [Build guide](docs/build.md) | [Design system](docs/design-system.md) | [Roadmap](docs/plan.md)

## Prototypes

[Report a bug, suggest a feature or ask a question](https://github.com/LunevNF/EGit/issues/new/choose). You can write issues, commit messages and pull requests in English or Russian.

Try the [desktop](prototype/index.html), [console](prototype/terminal.html) or [shell](prototype/shell.html) mockups with sample data. They are separate from the installed client. Do not enter credentials.

---

<a id="russian"></a>

# EGit на русском языке

<p align="center">
  <a href="https://t.me/LNF777"><img src="docs/media/telegram.svg" height="42" alt="Telegram @LNF777"></a>
  <a href="https://github.com/LunevNF/EGit/releases"><img src="docs/media/windows.svg" height="42" alt="Windows x64 EXE / ZIP"></a>
  <a href="https://github.com/LunevNF/EGit/releases"><img src="docs/media/linux.svg" height="42" alt="Linux x64 DEB / tar.gz"></a>
  <a href="#donate-ru"><img src="docs/media/support-ru.svg" height="42" alt="Поддержать EGit в USDT"></a>
</p>

Разработчик и издатель [LunevNF](https://github.com/LunevNF) | [Telegram @LNF777](https://t.me/LNF777)

*С заботой из России*

[Галерея](#gallery-ru) | [Проводник](#explorer-ru) | [Поддержать проект](#donate-ru)

## Начните с папки

Откройте общую папку проектов и нажмите **Найти вложенные**. Если в двух проектах есть свой `backend`, в дереве каждый останется под своей родительской папкой. Назначьте папку **корнем проекта**, чтобы работать с её репозиториями вместе. EGit сохраняет метку без перемещения файлов.

| Задача | Как это сделать |
|---|---|
| Найти рабочую копию | Нажмите `Ctrl+K` и введите имя, путь или ветку. Звёздочкой можно добавить в **Избранное** как отдельный репозиторий, так и целую папку. |
| Проверить проект перед обновлением | Отфильтруйте репозитории по правкам, входящим или исходящим коммитам. Пока идёт локальная проверка, виден последний сохранённый статус. Чтобы получить свежие данные с сервера, нажмите **Извлечь**. |
| Обновить несколько репозиториев | Поставьте галочки, выберите «Извлечь», «Вытянуть» или «Отправить» и проверьте список веток. Вытягивание требует чистой рабочей копии и возможности fast-forward. Результат виден для каждого репозитория. Остановка очереди сохраняет уже выполненные операции. |
| Открыть репозиторий | Один клик по строке открывает историю. Если есть правки, первая строка ведёт к ним. Отметьте A и B для сравнения двух коммитов без переключения ветки. |

<a id="gallery-ru"></a>

## Галерея

Время коммитов отображается в вашем часовом поясе с точностью до секунды. При каждом выпуске снимки и GIF создаются заново на демонстрационных данных.

[18 снимков](docs/media/ru/README.md) | [Демонстрация в GIF](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/tour.gif) | [Дерево проектов](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/projects.jpg) | [Выбор ветки](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/branches.jpg) | [Меню файла](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/menu.jpg) | [Вертикальный экран](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/portrait.jpg)

[![Граф коммитов на демонстрационных данных](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/history-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/history.jpg)

## Установка и запуск

Установите Git и выберите один пакет из [последнего релиза](https://github.com/LunevNF/EGit/releases/latest). В разделе Tags лежат архивы исходного кода.

| Платформа | Пакет | Запуск |
|---|---|---|
| Windows x64 | Установщик EXE или переносимый ZIP | Запустите EGit после установки или распакуйте весь ZIP и откройте `egit-gui.exe`. Для окна нужен WebView2. |
| Debian или Ubuntu x64 | `egit_*.deb` | Полный пакет включает графический клиент, консоль и командную строку. |
| Linux x64 по SSH | `egit-terminal_*.deb` | Запустите `egit-tui /путь/к/репозиторию`. Графическая среда и WebKitGTK не требуются. |
| Другие дистрибутивы Linux x64 | Архив tar.gz | Перед распаковкой проверьте [зависимости](docs/linux.md). |

Пакеты без цифровой подписи. Сверьте хеш с `SHA256SUMS`. Не используйте версию 0.1.4 на рабочих копиях из-за риска потери игнорируемых файлов и изменений в индексе. [Установка в Windows](docs/installer.md) | [Установка в Linux](docs/linux-install.md)

## Проверка правок и коммит

История подгружается по 300 коммитов при прокрутке. Счётчик показывает, сколько коммитов загружено из общего количества. Поиск и сортировка по столбцам охватывают всю историю. Нажмите **«Граф»**, чтобы вернуть порядок по дате с учётом связей между коммитами.

**Профили авторов.** Git сначала применяет `.mailmap`. В настройках откройте «Профили авторов», выберите основную запись и отметьте другие адреса. Чтобы отвязать адрес, снимите галочку и сохраните. По умолчанию профиль действует во всех репозиториях на этом устройстве. Для исключений выберите «Этот репозиторий». В карточке видна почта из коммита, при наведении на автора — связанные адреса. EGit сначала ищет фото по исходной почте, затем по связанным адресам. Поиск учитывает исходное имя и все адреса профиля.

**Аватары авторов.** В графическом клиенте и встроенной консоли EGit запрашивает фото у GitHub, GitLab или Forgejo по SHA коммита. Если фото нет, по умолчанию EGit отправляет в Gravatar хеш SHA-256 почты автора, в том числе для приватных репозиториев. Чтобы пропустить этот запрос, отключите **Gravatar** в настройках. Фото кешируются на диске на семь дней. При следующем просмотре после этого срока EGit обновляет фото в фоне. Без сети остаётся прежнее фото, а если его нет, видны инициалы.

В проектах доступны сортировки внутри папок по имени, типу сервера, ветке, правкам, входящим и исходящим коммитам и последней активности.

1. Откройте **Незакоммиченные изменения** над графом. Выберите файл для просмотра правок. Список с путями и дерево папок переключаются над файлами.
2. **В графическом клиенте флажки выделяют файлы.** Используйте Ctrl+A, Ctrl+клик или Shift+клик. Нажмите ПКМ по выделению или откройте меню с тремя точками. Кнопки «В индекс» и «Из индекса» срабатывают сразу. Галочка рядом со статистикой строк отмечает версию в индексе. Отмена правок восстановит перечисленные отслеживаемые файлы из индекса. Если файл изменился после индексации, видны две строки. В коммит войдёт только версия из индекса. Проверьте весь индекс, включая изменения, добавленные вне EGit. В режиме «Профи» можно подготовить отдельные блоки.
3. Нажмите правой кнопкой на файл в «Правках». В зависимости от состояния можно открыть внешний редактор, скопировать путь, добавить файл в индекс, убрать из индекса, отменить правки или удалить файл. Отмена правок возвращает версию из индекса. После удаления можно восстановить копию из `egit-trash` в служебном каталоге Git.
4. Введите сообщение, проверьте список и создайте коммит. Перед отправкой сверьте счётчик исходящих коммитов, ветку и сервер.

Редактор запоминает режим «Рядом» или «В строку», перенос строк, развёрнутый вид и масштаб текста. Начальный масштаб 80%. Клавиша `F` разворачивает редактор, `Esc` возвращает список файлов. `F7` и `Shift+F7` переключают правки, `Alt+Down` и `Alt+Up` переключают файлы. Высота строки истории по умолчанию 22 пикселя. Исходный вид доступен в настройках.

### Правка опубликованного коммита

Команда [«Изменить коммит»](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/edit.jpg) позволяет изменить сообщение, имя автора и почту. В последний коммит ветки можно также включить изменения из индекса. Выберите один из последних 300 коммитов по первому родителю. В отрезке от него до HEAD не должно быть слияний и подписанных коммитов. Незавершённые операции и обязательная подпись могут блокировать правку.

При сохранении меняются SHA выбранного и последующих коммитов. Прежняя вершина остаётся в `refs/egit/undo/`. Отправка на сервер требует отдельного подтверждения и включает все локальные коммиты ветки. Сначала договоритесь с коллегами. EGit проверяет ожидаемый SHA серверной ветки через `--force-with-lease`. Если ветка изменилась, проверьте её историю.

## Окно EGit и терминал

Графический клиент, встроенная консоль, отдельный терминал и CLI используют общее ядро на Rust. Кнопка **TUI** переключает текущее окно в консольный режим. Для отдельного сеанса запустите `egit-tui`. Обе компоновки окна адаптируются к вертикальному монитору и запоминают размер и положение.

| Задача | Окно EGit | Отдельный терминал |
|---|---|---|
| Сменить тему | В GUI 25 тем. Нажмите кнопку справа вверху или Ctrl+K и «Тема оформления». Во встроенной консоли доступны 24 темы в верхнем списке. | F7 открывает список из 24 тем. Выберите стрелками или введите номер. Enter применяет выбор, Esc отменяет. T переключает темы по очереди. |
| Задать оболочку для запуска и ПКМ | `Ctrl+,` или «Настройки» | F6 |
| Создать репозиторий | «Создать Git» в папке без Git | Открыть папку, нажать I и указать начальную ветку |
| Найти вложенный проект | Ctrl+K, папка и «Найти вложенные» | / и слова из имени, пути или ветки |
| Сравнить произвольные коммиты | «История», поля A/B, выбор родителя | A, B, X для обмена, D для двух SHA, M для родителя |
| Подготовить коммит | Файлы или отдельные блоки в «Профи» | Пробел для файла, в «Профи» [ и ] для блоков, U и C |
| Перенести коммит, выпустить версию | История и ветки, GitFlow | G для команд Git |
| Открыть PR/MR и проверки | Сервер -> PR, MR и релизы | S для API хостингов |

EGit выбирает язык системы. Если он не поддерживается, включается английский. В настройках доступны английский, русский, упрощённый китайский, немецкий, французский, арабский и испанский. В терминале нажмите F9. Сообщения сервера и данные репозитория сохраняют исходный язык.

## Ветки, ревью и выпуски

Перед слиянием проверьте прогноз конфликтов. Для отдельных файлов доступен [редактор конфликтов](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/conflicts.jpg). Для Git Flow сначала создайте `develop` от `main`. Завершение релиза выполняет локальное слияние и создаёт тег. Перед публикацией отправьте ветки и тег на сервер.

## Подключить аккаунт

В GUI и встроенной консоли нажмите Ctrl+K -> «Аккаунты» и выберите GitHub, GitLab или Forgejo. В отдельном egit-tui нажмите S -> login. В CLI используйте `egit hosting github _ login`, затем `egit hosting github _ whoami`. Код GitHub вводится на сайте в браузере.

Для GitHub.com и GitLab.com в клиенте уже есть публичные идентификаторы приложений. Для своего сервера укажите HTTPS-адрес и открытый Client ID. Подключение даёт доступ к REST API, включая PR/MR и релизы. Для clone, fetch и push настройте SSH или помощник учётных данных Git. [Профили, хранение и выход](docs/native.md#серверы), [Настройки Forgejo при сборке](docs/build.md#профиль-forgejo-при-сборке).

В разделе [«Сервер»](https://raw.githubusercontent.com/LunevNF/EGit/gallery/docs/media/ru/server.jpg) доступны PR, MR, проверки и релизы. Профиль API, доступ Git и автор коммитов настраиваются отдельно. [Руководство](docs/native.md) описывает rebase, ревью и подключение ИИ.

<a id="explorer-ru"></a>

## EGit в Проводнике

При первой установке в Windows меню Проводника и ярлык на рабочем столе включены по умолчанию. Нажмите правой кнопкой на файл, папку или свободное место внутри папки и раскройте EGit. В Windows 11 сначала может понадобиться «Показать дополнительные параметры».

[![Схема подменю EGit для файла и папки](docs/media/ru/explorer.svg)](docs/shell.md)

- **Папка**. Найдите вложенные репозитории, создайте новый или покажите только проекты с правками. У отмеченной папки команда «Сделать корнем проекта» меняется на «Снять метку корня проекта».
- **Фон папки**. Нажмите правой кнопкой на свободное место и выберите «Переключить метку корня проекта».
- **Файл**. Посмотрите авторов строк, сравните с HEAD, добавьте файл в индекс или уберите его оттуда.

Оболочку по умолчанию можно выбрать в настройках (`Ctrl+,`). «Разово в GUI» и «Разово в консоли EGit» действуют только на текущий запуск. «Открыть в терминале» запускает отдельный терминальный клиент.

<a id="donate-ru"></a>

## Поддержать EGit

**Тебе понравился EGit? Ты можешь поддержать автора донатом :)**

**USDT в сети Ethereum (ERC-20)**. Скопируй адрес или отсканируй QR-код. Он содержит только адрес. Перед отправкой проверь монету и сеть в кошельке.

```text
0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31
```

<img src="docs/media/usdt-erc20.png" width="174" alt="USDT ERC-20 QR">

## Исходный код и участие

EGit бесплатен для личного и корпоративного использования. Исходный код доступен для изучения, внутренней доработки и подготовки PR. Продажа, платный доступ и распространение сторонних сборок запрещены. Во всех копиях, включая форки, сохраняйте данные автора и издателя, контакты и реквизиты для донатов согласно пункту 4.1 [лицензии](LICENSE).

[Официальный репозиторий](https://github.com/LunevNF/EGit) | [Выпуски](https://github.com/LunevNF/EGit/releases) | [Лицензия](LICENSE) | [Предложить изменение](CONTRIBUTING.md) | [Безопасность](SECURITY.md)

## Сборка из исходников

Установите Rust, Git и [зависимости Tauri](https://v2.tauri.app/start/prerequisites/). Из корня проекта выполните нужную команду.

~~~sh
cargo run --locked -p egit-gui -- . --projects
cargo run --locked -p egit-tui -- .
cargo run --locked --bin egit -- status .
cargo test --workspace --locked
~~~

После слияния PR в `main` запускаются [сборки Windows и Linux](.github/workflows/release.yml). Если менялись только README.md и файлы в `docs/media/`, выпуск пропускается. [Сборка](docs/build.md) | [Дизайн-система](docs/design-system.md) | [План](docs/plan.md)

## Прототипы

[Сообщить об ошибке, предложить улучшение или задать вопрос](https://github.com/LunevNF/EGit/issues/new/choose). Для обращений, сообщений коммитов и описаний PR можно выбрать английский или русский язык.

[Графическое окно](prototype/index.html), [консоль](prototype/terminal.html) и [контекстное меню](prototype/shell.html) можно попробовать на демонстрационных данных отдельно от клиента. Не вводите в макеты настоящие учётные данные.
