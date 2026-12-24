[English](#english) | [Русский](#russian)

<a id="english"></a>

<p align="center"><img src="crates/gui/icons/icon.png" width="82" alt="EGit"></p>
<h1 align="center">EGit</h1>
<p align="center"><strong>Find a repository. Compare any two commits. Ship a release.</strong><br>
Windows and Linux, desktop and terminal, one Rust core.</p>

<p align="center">
  <a href="https://t.me/LNF777"><img src="docs/media/telegram.svg" height="42" alt="Telegram @LNF777"></a>
  <a href="https://github.com/LunevNF/EGit/releases"><img src="docs/media/windows.svg" height="42" alt="Windows x64 EXE / ZIP"></a>
  <a href="https://github.com/LunevNF/EGit/releases"><img src="docs/media/linux.svg" height="42" alt="Linux x64 DEB / tar.gz"></a>
  <a href="#support"><img src="docs/media/support.svg" height="42" alt="Support EGit with USDT"></a>
</p>

<p align="center">Developer and publisher <a href="https://github.com/LunevNF">LunevNF</a> | <a href="https://t.me/LNF777">Telegram @LNF777</a><br><em>Made with care in Russia</em></p>

<p align="center"><a href="#gallery">Gallery</a> | <a href="#install-and-start">Install</a> | <a href="#explorer">File Explorer</a> | <a href="#support">Donate</a> | <a href="#russian">Русский</a></p>

[![Commit graph and history with sample data](docs/media/history-preview.webp)](docs/media/history.jpg)

**[Download EGit for Debian and Ubuntu (.deb), Linux (.tar.gz) or Windows (.exe and .zip)](https://github.com/LunevNF/EGit/releases)**

Use the download links at the top of the newest release. The Tags page lists source archives. Avoid version 0.1.4 on working copies due to a risk of losing ignored files or staged changes.

[Official repository](https://github.com/LunevNF/EGit) | [Releases](https://github.com/LunevNF/EGit/releases) | [License](LICENSE) | [Contributing](CONTRIBUTING.md) | [Security](SECURITY.md)

EGit is a Git client for Windows and Linux. Point it at a folder of projects, find nested repositories by path or branch, compare any two commits, and review a release from the same workspace.

The GUI, built-in console, standalone terminal and CLI share a Rust core. Commands can change files, the index, branches and remote projects. Use a trusted working copy. To explore with sample data, try the [prototypes](#prototypes).

EGit is free for personal and business use under its [own license](LICENSE). You can inspect the code, modify it internally and submit changes to the official repository. The license prohibits selling EGit, charging for access and redistributing unofficial builds, including free copies. Preserve the original author and publisher credits, contacts and donation details in all copies, including forks. See section 4.1.

<a id="gallery"></a>

## Gallery

[12 full-resolution screenshots](docs/media/README.md) | [Animated tour](docs/media/tour.gif) | [Project tree](docs/media/projects.jpg) | [Server](docs/media/server.jpg) | [Compare commits](docs/media/compare.jpg)

[![Built-in console with sample data](docs/media/console-preview.webp)](docs/media/console.jpg)

## Install and start

Choose one package for Debian or Ubuntu. The full `egit_*.deb` includes the GUI. For SSH or a machine without a desktop, install `egit-terminal_*.deb` and run `egit-tui /path/to/repository`. The standalone terminal needs no WebKitGTK or WebView2. See [Linux installation options](docs/linux-install.md).

1. Install Git. The Windows GUI uses WebView2. See [Linux dependencies](docs/linux.md) and [installer details](docs/installer.md).
2. Pick the package for your OS on the Releases page. For a portable build, extract the entire archive and keep all three executables together. The archive includes `native.md` and `build.md`.
3. Launch `egit-gui` or run `egit-tui` in a UTF-8 terminal. Select the parent directory and choose “Find nested”. Search by name, path or branch. Open a result to inspect it without changing branches.

After a pull request merges into `main`, the [GitHub workflow](.github/workflows/release.yml) checks the merge commit and tests both platforms before publishing a GitHub release. Changes limited to README.md and `docs/media/` skip publication. Windows x64 targets an EXE installer and portable ZIP. Linux x64 targets two DEB packages and a portable tar.gz. These automated builds are unsigned. Verify the repository owner and compare the file hash with `SHA256SUMS` before installing. See [build instructions](docs/build.md) to build locally.

## Daily workflows

Switch between a flat file list and a folder tree in history, changes or comparisons. The list shows the directory below the file name. The tree keeps each checkbox with its file. The standalone terminal uses F10. All three interfaces remember the same preference.

In **Projects**, choose the parent folder with **Browse** or paste its path and press Enter. Select a folder on the left to limit the repository list and search to that project. Open History or Changes for a repository. Click its name in the header to switch within the project. Ctrl+K searches the full catalog. Scanning is local and can be stopped.

Open the folder menu and choose **Set as project root** to group repositories without moving files. In the standalone terminal press E in the projects pane to open its menu. Star a folder to find it under **Favorites**. **Newest first** preserves the tree. **Activity feed** shows repositories in a flat list. Activity is an estimate based on local metadata, including HEAD, the reflog and directory timestamps. Refresh status to include modified files. Checks are limited to the first 1,024 changed paths and a 100 ms metadata budget per repository. The folder menu and filters are available in the [interactive prototype](prototype/explorer.html).

Select a project folder to see each current branch, changed files and incoming and outgoing commits. **Refresh status** uses local tracking data. Check individual repositories or use the header checkbox to select all visible rows. Filtering removes hidden rows from the selection. **Fetch** updates tracking data. **Pull** only fast-forwards clean branches with known incoming commits. **Push** sends outgoing commits without force. Review branches and skipped repositories before confirming. Results are per repository. Stopping the queue does not undo completed operations. Press U on a group in the native terminal. Use Space to toggle one row, A for all rows, and F2, F3 or F4 to preview Fetch, Pull or Push.

EGit opens maximized on first launch. The GUI and built-in console share a window and remember its size, position and maximized state. Double-click empty space in the header to toggle maximization. On Wayland, the compositor controls window placement.

Open **About EGit** from the logo or Settings, or press F12 in the standalone terminal. It shows the version, publisher, [Telegram](https://t.me/LNF777) and optional USDT donations on Ethereum (ERC-20).

EGit follows the system language and falls back to English. Choose English, Russian, Simplified Chinese, German, French, Arabic or Spanish under **Settings** (`Ctrl+,`) in either desktop layout, or press F9 on the standalone terminal home screen. The choice is shared. Windows updates the registered Explorer menu when you change the language. Git output, server responses and repository data retain their original language. Arabic text shaping in the standalone terminal depends on the terminal emulator.

In a tall desktop window, the graph and diff use the full width. The built-in console places projects and files side by side above them. In the GUI, commit details move below the graph and the file list moves above the editor.

Use **Fetch** to refresh the incoming and outgoing counts without changing working files. **Pull** only fast-forwards. **Push** shows the destination before sending. If both counts are positive, review the divergence first. In the standalone terminal use F2, F3 and F4 on the main screen. The desktop history uses 22 px rows by default. Change the density with `Ctrl+,`.

Choose Easy for routine changes and Git Flow. Pro adds advanced operations such as staging selected hunks. The TUI button switches the current window to a console layout. The separate `egit-tui` runs in a system terminal.

| Task | EGit window | Standalone terminal |
|---|---|---|
| Find a project | Ctrl+K and search by path or branch | `/` and search terms |
| Pick a theme | Top-right button or Ctrl+K and “Theme”. The GUI has 25 themes and the console has 24. | F7 opens all 24 themes. Use arrows or a number, Enter to apply and Esc to cancel. T cycles themes. |
| Set the default for files and folders | `Ctrl+,` or “Settings” | F6 |
| Compare any two commits | History, mark A and B, then compare. Enter two full SHAs for older revisions. | A and B, X to swap, D for two SHAs, M for a merge parent |
| Stage and commit | Select a file or a text hunk in Pro | Space for a file, `[` and `]` to select a hunk, U to stage or unstage, C to commit |
| Create a local repository | “Init Git” in a directory without Git | Open the directory, press I and enter the initial branch |
| Cherry-pick or prepare a release | History, branches and Git Flow | G opens Git commands |
| Open PRs, MRs, checks and releases | “Server” | S opens hosting commands |

In history, filter by path, author, message or SHA. Compare side by side or inline without checking out either revision. In the GUI editor, F toggles focus mode, Esc returns, F7 and Shift+F7 move between changes, and Alt+Down and Alt+Up switch files. The context menu supports file history, blame, comparison with HEAD and staging. See the [context menu guide](docs/shell.md).

Before committing, review the entire index, including changes staged outside EGit. Create `develop` from `main` before using Git Flow. Finishing a release merges locally and creates a tag. Push branches and the tag explicitly before publishing a release. The [client guide](docs/native.md) covers conflict resolution, rebase and AI commit suggestions. AI is off until configured.

<a id="explorer"></a>

## EGit in File Explorer

Windows setup selects the Explorer menu and desktop shortcut by default on first install. Right-click a file, folder or folder background and open EGit. On Windows 11, first check Show more options.

[![Diagram of the file and folder submenus in Explorer](docs/media/explorer.svg)](docs/shell.md)

Check file history, compare with HEAD or stage a file. On a folder, find nested projects, list dirty repositories or initialize Git. Choose your default interface with `Ctrl+,` or override it once in the submenu.

<a id="support"></a>

## Support EGit

**Enjoying EGit? You can support the developer with a donation :)**

**USDT on Ethereum (ERC-20)**. Copy the address or scan the QR code. It contains only the address. Select and verify the asset and network in your wallet before sending.

```text
0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31
```

<img src="docs/media/usdt-erc20.png" width="174" alt="USDT ERC-20 QR">

## Connect a hosting account

In either window view press Ctrl+K and open “Accounts”. In `egit-tui` press S and choose `login`. Choose GitHub, GitLab or Forgejo, check the permissions and confirm in your browser. Enter the GitHub device code only on GitHub. Run these commands in the CLI.

~~~sh
egit hosting github _ login
egit hosting github _ whoami
~~~

GitHub.com and GitLab.com have built-in public client IDs. For your own server provide its HTTPS address and public client ID. OAuth authorizes the REST API for reviews and releases. Configure SSH or a Git credential helper separately for clone, fetch and push. See [profiles and logout](docs/native.md#hosting-services), [Forgejo build settings](docs/build.md#forgejo-profile-at-build-time) and [provider support](docs/hosting.md).

## Build from source

Install Rust, Git and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). From the repository root run the command for your client.

~~~sh
cargo run --locked -p egit-gui -- . --projects
cargo run --locked -p egit-tui -- .
cargo run --locked --bin egit -- status .
cargo test --workspace --locked
~~~

## Prototypes

Open the extracted [desktop](prototype/index.html), [console](prototype/terminal.html) and [file manager](prototype/shell.html) in Chrome. They use independent sample data and reset on reload. Try comparing `5ef82bc` with `a91f82c`, selecting `src/metrics.ts` and switching views. Do not enter real credentials.

## Project notes

[Client comparison](docs/alternatives.md) | [Roadmap](docs/plan.md) | [Design system](docs/design-system.md) | [Acceptance tests](docs/acceptance.md) | [Prototype parity](docs/parity.md) | [Release audit](docs/audit.md)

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

**[Скачать EGit для Debian и Ubuntu (.deb), Linux (.tar.gz) или Windows (.exe и .zip)](https://github.com/LunevNF/EGit/releases)**

Ссылки на пакеты находятся в начале последнего выпуска. В разделе Tags лежат архивы исходников. Не используйте версию 0.1.4 на рабочих копиях из-за риска потери игнорируемых файлов и изменений в индексе.

[Официальный репозиторий](https://github.com/LunevNF/EGit) | [Выпуски](https://github.com/LunevNF/EGit/releases) | [Лицензия](LICENSE) | [Предложить изменение](CONTRIBUTING.md) | [Безопасность](SECURITY.md)

EGit бесплатен для личного и корпоративного использования. Исходный код доступен для изучения, внутренней доработки и подготовки PR. Продажа, платный доступ и распространение сторонних сборок запрещены. Во всех копиях, включая форки, сохраняйте данные автора и издателя, контакты и реквизиты для донатов согласно пункту 4.1 [лицензии](LICENSE).

EGit помогает работать с десятками проектов в Windows и Linux. Укажите родительскую папку, найдите вложенный репозиторий по пути или ветке, сравните два коммита и подготовьте выпуск.

Графическое окно, встроенная консоль, отдельный терминал и CLI используют общее ядро на Rust. Команды меняют файлы, индекс, ветки и серверные проекты. Для знакомства без записи используйте макеты ниже.

<a id="gallery-ru"></a>

## Галерея

[12 снимков в полном разрешении](docs/media/ru/README.md) | [Демонстрация в GIF](docs/media/ru/tour.gif) | [Дерево проектов](docs/media/ru/projects.jpg) | [Сервер](docs/media/ru/server.jpg)

[История и граф](docs/media/ru/history.jpg) | [Консоль](docs/media/ru/console.jpg) | [Сравнение коммитов](docs/media/ru/compare.jpg) | [Разрешение конфликтов](docs/media/ru/conflicts.jpg)

## Установка и запуск

Для Debian и Ubuntu выберите один пакет. Полный `egit_*.deb` включает графическую оболочку. Для SSH или системы без рабочего стола установите `egit-terminal_*.deb` и запустите `egit-tui /путь/к/репозиторию`. Отдельный терминал работает без WebKitGTK и WebView2. [Настройка в Linux](docs/linux-install.md).

1. Установите Git. Для GUI в Windows нужен WebView2. См. [зависимости Linux](docs/linux.md) и [установщики](docs/installer.md).
2. В разделе «Выпуски» выберите пакет для своей ОС. Переносимый архив распакуйте целиком, оставив три программы в одной папке.
3. Откройте `egit-gui` или запустите `egit-tui` в терминале с UTF-8. Укажите родительскую папку и выберите «Найти вложенные». Поиск учитывает имя проекта, путь и ветку. Открытие результата не переключает ветку.

После слияния PR в `main` [GitHub Actions](.github/workflows/release.yml) проверяет коммит слияния и запускает тесты для обеих платформ перед автоматической публикацией релиза на GitHub. Если изменились только README.md и файлы в `docs/media/`, выпуск пропускается. Для Windows x64 предусмотрены установщик EXE и переносимый ZIP, для Linux x64 два пакета DEB и архив tar.gz. Эти сборки не подписаны. Перед установкой проверьте владельца репозитория и сверьте хеш файла с `SHA256SUMS`.

Для сборки из исходников нужны Rust и [зависимости Tauri](https://v2.tauri.app/start/prerequisites/). Из корня репозитория выполните команду для нужной оболочки.

~~~sh
cargo run --locked -p egit-gui -- . --projects
cargo run --locked -p egit-tui -- .
cargo run --locked --bin egit -- status .
cargo test --workspace --locked
~~~

[Руководство](docs/native.md), [Сборка и системные меню](docs/build.md), [План](docs/plan.md), [Интеграции](docs/hosting.md). В переносимом архиве native.md и build.md лежат рядом с программами.

## Повседневная работа

В истории, изменениях и сравнении можно переключаться между списком и деревом. В списке каталог виден под именем файла. В дереве флажок сдвигается вместе с файлом. В отдельном терминале нажмите F10. Все три интерфейса сохраняют выбор в общем профиле.

В разделе «Проекты» выберите корневую папку через «Обзор» или вставьте путь и нажмите Enter. Выберите папку слева, чтобы ограничить список и поиск репозиториями этого проекта. Откройте историю или изменения нужного репозитория. Нажмите на его имя в шапке для переключения внутри проекта. Ctrl+K ищет по всему каталогу. Поиск по диску работает локально, его можно остановить.

В меню папки выберите «Сделать корнем проекта». Файлы останутся на месте. В отдельном терминале нажмите E в панели проектов для вызова меню. Звезда добавляет папку в «Избранное». Режим «Сначала свежие» сохраняет дерево, а «Лента изменений» показывает репозитории одним списком. Время активности оценивается по локальным данным HEAD, журнала Git и каталога. Обновите статус, чтобы учесть правки файлов. Проверка метаданных ограничена первыми 1024 изменёнными путями и бюджетом в 100 мс на репозиторий. Меню и фильтры можно попробовать в [интерактивном макете](prototype/explorer.html).

Выберите папку проекта, чтобы увидеть текущую ветку, число изменённых файлов, входящих и исходящих коммитов каждого репозитория. «Обновить статус» использует локальные данные. Отметьте отдельные репозитории или выберите все видимые строки верхним флажком. Скрытые фильтром строки исключаются из выбора. «Извлечь» обновляет сведения об удалённых ветках. «Вытянуть» обновляет чистые ветки с известными входящими коммитами только в режиме fast-forward. «Отправить» публикует исходящие коммиты без принудительной перезаписи. Перед подтверждением проверьте ветки и пропущенные репозитории. Результат виден по каждому репозиторию. Остановка очереди сохраняет уже выполненные операции. В нативном терминале нажмите U на группе. Пробел переключает выбор строки, A выбирает все строки. F2, F3 и F4 открывают подтверждение извлечения, вытягивания и отправки соответственно.

При первом запуске EGit разворачивается в пределах рабочего стола. Графический интерфейс и встроенная консоль используют одно окно и запоминают его размер, положение и развёрнутое состояние. Двойной щелчок по свободному месту в шапке переключает размер окна. В Wayland положение окна выбирает оконный менеджер.

Нажмите на логотип или откройте «О программе» в настройках. В отдельном терминале нажмите F12. Здесь указаны версия, издатель, [Telegram](https://t.me/LNF777) и реквизиты для добровольной поддержки в USDT через Ethereum (ERC-20).

EGit определяет язык системы. Если он не поддерживается, используется английский. В настройках (`Ctrl+,`) обеих оболочек или по F9 на главном экране отдельного терминала можно выбрать английский, русский, китайский (упрощённый), немецкий, французский, арабский или испанский. Выбор общий. В Windows при смене языка обновляется и зарегистрированное меню Проводника. Вывод Git, ответы серверов и данные репозитория сохраняют исходный язык. Отображение арабской письменности в системной консоли зависит от терминала.

В вертикальном окне граф и сравнение занимают всю ширину рабочей области. Встроенная консоль показывает проекты и файлы рядом над графом. В GUI сведения о коммите переходят под граф, а файлы располагаются над редактором.

**Извлечь** обновляет сведения о ветках и счётчики без изменения рабочих файлов. **Вытянуть** выполняет только прямое обновление ветки. **Отправить** показывает назначение перед отправкой. Если есть и входящие, и исходящие коммиты, сначала изучите расхождение веток. На главном экране отдельного терминала используйте F2, F3 и F4 соответственно. По умолчанию высота строки истории в окне EGit составляет 22 пикселя. Плотность можно изменить через `Ctrl+,`.

В лёгком режиме доступны основные операции и Git Flow. В режиме «Профи» можно выбирать отдельные блоки изменений. Перед коммитом проверьте весь индекс, включая файлы, добавленные вне EGit.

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

Код использует Git CLI, SQLite и REST API. Открывайте доверенные репозитории. ИИ отключён без явной настройки. Доступны OAuth, разбор конфликтов, rebase и ревью. Кнопка TUI переключает вид в текущем окне. Отдельный egit-tui запускается из палитры Ctrl+K. Выбор оболочки по умолчанию применяется к следующим запускам и действиям из [меню файла или папки](docs/shell.md).

Для Git Flow создайте `develop` от `main`. Завершение релиза выполняет локальное слияние и создаёт тег. Явно отправьте ветки и тег перед публикацией.

[Результаты приёмки](docs/acceptance.md), [Сравнение с прототипом](docs/parity.md), [Установщики](docs/installer.md), [Linux](docs/linux.md). Среди оставшихся задач проверка на чистых системах, подпись и обновления. Версия для macOS отложена.

<a id="explorer-ru"></a>

## EGit в Проводнике

При первой установке в Windows меню Проводника и ярлык на рабочем столе включены по умолчанию. Нажмите правой кнопкой на файл, папку или свободное место внутри папки и раскройте EGit. В Windows 11 сначала может понадобиться «Показать дополнительные параметры».

[![Схема подменю EGit для файла и папки](docs/media/explorer.svg)](docs/shell.md)

Выберите оболочку по умолчанию в настройках через `Ctrl+,`. Команды разового запуска сохраняют ваш выбор для следующего открытия.

<a id="donate-ru"></a>

## Поддержать EGit

**Тебе понравился EGit? Ты можешь поддержать автора донатом :)**

**USDT в сети Ethereum (ERC-20)**. Скопируй адрес или отсканируй QR-код. Он содержит только адрес. Перед отправкой проверь монету и сеть в кошельке.

```text
0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31
```

<img src="docs/media/usdt-erc20.png" width="174" alt="USDT ERC-20 QR">

## Подключить аккаунт

В GUI и встроенной консоли нажмите Ctrl+K -> «Аккаунты» и выберите GitHub, GitLab или Forgejo. В отдельном egit-tui нажмите S -> login. В CLI используйте `egit hosting github _ login`, затем `egit hosting github _ whoami`. Код GitHub вводится на сайте в браузере.

Для GitHub.com и GitLab.com в клиенте уже есть публичные идентификаторы приложений. Для своего сервера укажите HTTPS-адрес и открытый Client ID. Подключение даёт доступ к REST API, включая PR/MR и релизы. Для clone, fetch и push настройте SSH или помощник учётных данных Git. [Профили, хранение и выход](docs/native.md#серверы), [Настройки Forgejo при сборке](docs/build.md#профиль-forgejo-при-сборке).

## Демонстрационные макеты

Распакуйте архив прототипа целиком. Откройте **[prototype/index.html](prototype/index.html)** в Chrome. Для самих макетов не нужны сервер, npm или Python. Вверху переключаются режимы и оболочка, внизу — меню проводника. Перезагрузка сбрасывает демо. Интерфейсы передают друг другу путь демонстрационного проекта, состояния Git в них независимы.

| Экран | Что попробовать |
|---|---|
| [Графический клиент](prototype/index.html) | Ctrl+K -> ввести `tools release` -> Enter. В исходном проекте выбрать коммит, файл, Cherry-pick. В разделе «Правки» выбрать файлы и создать коммит. Переключиться в лёгкий режим. Git Flow -> Подготовить релиз -> Создать и перейти к PR |
| [Консольный интерфейс](prototype/terminal.html) | Выбрать «Матрица» или монохромную тему. Клавиши 1–4 переключают панели, / ищет проекты, Space меняет индекс, C открывает коммит, F — Git Flow, R — PR/MR, Y — cherry-pick, ? — справку |
| [Проводник и ПКМ](prototype/shell.html) | ПКМ по session.ts -> EGit -> Кто менял строки -> строка -> назад. «Найти все Git» -> выбрать вторую orbit-api -> «EGit для папки» -> открыть в консоли |

### Сравнение файлов в макете

При наличии изменений клиент начинает с «Правок». В истории выберите коммит и файл, в PR/MR нажмите «Посмотреть изменения». Сравнение занимает основную область. Переключатель «Рядом / В строку» меняет раскладку, новый файл выводится в одну колонку. У каждой ревизии есть снимок файлов. Для одного коммита показаны изменения относительно первого родителя, для корневого — относительно пустого дерева. Правки и PR используют учебные данные.

| Клавиши | Действие |
|---|---|
| F / Esc | Развернуть редактор на окно / вернуться |
| F7 / Shift+F7 | Следующая / предыдущая правка |
| Alt+↓ / Alt+↑ | Следующий / предыдущий файл |
| Ctrl+Enter | Создать демокоммит из отмеченных файлов |

### История и граф веток в макете

В GUI откройте «История». Отметьте два квадрата слева от графа, нажмите «Сравнить A -> B». Можно выбрать строку и нажать Ctrl/Cmd при клике по второй. Стрелки перемещают выделение, A и B задают стороны, Enter открывает сравнение. Для поиска подойдут путь, автор, часть SHA или сообщения. Выбор ветки показывает её предков. Метки сохраняются при поиске и возврате из редактора.

В TUI нажмите 2, выберите строку и нажмите A. Перейдите стрелками на другой коммит и нажмите B. Сравнение откроется сразу. Панель 3 выбирает файл, X меняет направление, Z разворачивает diff, Esc возвращает. H открывает поиск. Доступны также кнопки мыши.

Попробуйте 5ef82bc -> a91f82c. У них семь отличающихся файлов. Откройте src/metrics.ts и переключите оболочку. Для встроенных ревизий передаются обе стороны и выбранный путь. Коммиты текущей сессии и созданные проекты остаются в своей странице. Пара 2c14e00 -> c693ac0 показывает разные коммиты с одинаковым содержимым.

### Создание проекта и настройка сервера в макете

Нажмите «Создать Git» в любой оболочке. Из проводника доступен путь Orbit -> «EGit для папки» -> «Создать Git здесь». Укажите папку, автора, ветку, шаблон .gitignore и сообщение. Можно остаться локально или выбрать «На сервер». Кнопка «Сервер» открывает настройку существующей рабочей копии. Мастер поддерживает новый проект и готовый URL, перед отправкой показывает проверку назначения и видимости.

Это демонстрация без доступа к диску и сети. Путь вводится вручную. Мастер проверяет дубли в каталоге и моделирует первый коммит из README и .gitignore. Не вводите реальные секреты. Полный сценарий работы с API и Git описан в [плане интеграций](docs/hosting.md).

## Проектирование

- [Дизайн-система](docs/design-system.md)
- [Сравнение клиентов и измеримые критерии удобства](docs/alternatives.md)
- [План продукта, архитектура, Git Flow, ИИ и выпуск всех сборок](docs/plan.md)
- [Команды ПКМ и нативная интеграция по ОС](docs/shell.md)

## Проверки

Основные тесты и порядок работы описаны в [руководстве для участников](CONTRIBUTING.md). Для проверки макетов выполните следующие команды.

~~~sh
python -m unittest tools.test_discover -v
node tools/test_revisions.js
node --check prototype/catalog.js
node --check prototype/desktop.js
node --check prototype/editor.js
node --check prototype/patches.js
node --check prototype/terminal.js
node --check prototype/shell.js
~~~

Для макетов на Windows проверены пять тестов сканера и синтаксис JavaScript. В Google Chrome проверены граф и инспектор, индекс и демокоммит, лёгкий режим, переход от релиза к PR, клавиши и смена темы консоли, авторство строки и возврат, переход ПКМ -> TUI -> GUI по полному пути одноимённого проекта, поиск по пути и ветке. Нативная установка, работа на других ОС и сравнительные замеры не проверялись.

[Аудит архитектуры и готовности к публикации](docs/audit.md)
