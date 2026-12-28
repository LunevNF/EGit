[English](#english) | [Русский](#russian)

<a id="english"></a>

<p align="center"><img src="crates/gui/icons/icon.png" width="64" alt="EGit"></p>
<h1 align="center">EGit</h1>
<p align="center"><em>Made with care in Russia</em><br>
EGit is <strong>free</strong> for personal and commercial use.</p>
<p align="center"><strong>Open a project folder. See which repositories have local edits, incoming commits or work ready to push.</strong><br>Git for Windows and Linux. Switch between a desktop view and a four-pane console, or run the standalone TUI over SSH.</p>

<p align="center">
  <a href="https://t.me/LNF777"><img src="docs/media/telegram.svg" height="42" alt="Telegram @LNF777"></a>
  <a href="https://github.com/LunevNF/EGit/releases/latest"><img src="docs/media/windows.svg" height="42" alt="Windows x64 EXE / ZIP"></a>
  <a href="https://github.com/LunevNF/EGit/releases/latest"><img src="docs/media/linux.svg" height="42" alt="Linux x64 DEB / tar.gz"></a>
  <a href="#support"><img src="docs/media/support.svg" height="42" alt="Support EGit with USDT"></a></p>

<p align="center"><a href="#install">Install</a> | <a href="#gallery">Gallery</a> | <a href="https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/tour.gif">Watch the tour</a> | <a href="docs/workflows.md#english">Guide</a> | <a href="#build">Build</a> | <a href="#russian">Русский</a></p>

> 📣 **Find EGit useful?** I’d love it if you shared [EGit](https://github.com/LunevNF/EGit) in a blog post, team chat, or developer community.

[![Project tree and repository status](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/projects-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/projects.jpg)

## 🗂️ From a folder to a commit

Open a parent folder and choose **Find nested**. Mark a project root to keep related repositories together. Press **Ctrl+K** to jump to a repository or command.

| Task | How |
|---|---|
| 🔎 Investigate changes | Right-click a folder or repository and select [Audit project](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/audit.jpg). Compare local clones, review sizes and check ignore rules offline. |
| Organize the tree | Expand nested repositories in the parent row. Exclusions hide generated folders in EGit only. Hover over an error for an explanation and the original Git message. |
| Check a workspace | Fetch updates for the selected repositories. Filter by incoming or outgoing commits and inspect activity on other branches. |
| Trace a change | Search the full history by author, message, SHA or path. Select A and B to compare revisions without switching branches. |
| Commit part of a change | Open **Uncommitted changes** above the graph. Stage files or individual hunks in Pro mode. Review the index before committing. |
| Review a branch | Preview a merge, cherry-pick a commit or open a PR/MR on GitHub, GitLab or Forgejo. |

<a id="gallery"></a>

## 🖼️ Gallery

[![Desktop commit graph, branches and changed files](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/history-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/history.jpg)

| Side-by-side diff | Built-in console |
|---|---|
| [![Compare two revisions](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/compare-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/compare.jpg) | [![Console with four panes](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/console-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/console.jpg) |
| **55 desktop themes** | **54 console themes** |
| [![Dark and light themes](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/themes-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/themes.jpg) | [![Console theme picker](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/console-themes-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/console-themes.jpg) |

[**All 28 screenshots**](docs/media/README.md) | [🎬 Animated tour](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/tour.gif) | [Conflict editor](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/console-conflicts.jpg) | [Portrait layout](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/portrait.jpg)

<a id="install"></a>

<a id="install-and-start"></a>

## 🚀 Install and start

[Download the latest release](https://github.com/LunevNF/EGit/releases/latest) and install Git. Choose one package for your system. The Tags page contains source archives.

| Platform | Package | How to start |
|---|---|---|
| Windows x64 | EXE installer or portable ZIP | Start EGit or extract the whole ZIP and run `egit-gui.exe`. The desktop window uses WebView2. |
| Debian or Ubuntu x64 | `egit_*.deb` | Install the desktop package for the GUI, console and command line. |
| Linux x64 over SSH | `egit-terminal_*.deb` | Run `egit-tui /path/to/repository` without a graphical desktop or WebKitGTK. |
| Other Linux x64 systems | Portable tar.gz | Check [system dependencies](docs/linux.md) before extracting. |

The builds are unsigned. Compare the package hash with `SHA256SUMS`. Avoid version 0.1.4 on working copies because it can lose staged changes or ignored files. [Windows setup](docs/installer.md) | [Linux installation](docs/linux-install.md)

<a id="explorer"></a>

**Windows Explorer** — right-click a folder or file to open EGit. On Windows 11 choose **Show more options**. [Menu commands](docs/shell.md)

**Accounts** — OAuth handles the hosting API. Configure SSH or a Git credential helper separately for clone, fetch and push. [Setup](docs/hosting.md)

**Author privacy** — when a photo is missing, EGit sends an email hash to Gravatar by default, even for private repositories. Disable Gravatar in Settings to opt out.

<a id="build"></a>

<a id="build-from-source"></a>

## 🛠️ Build from source

Install Rust, Git and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). Run a client from the repository root or execute the test suite.

~~~sh
cargo run --locked -p egit-gui -- . --projects
cargo run --locked -p egit-tui -- .
cargo run --locked --bin egit -- status .
cargo test --workspace --locked
~~~

[Build guide](docs/build.md) | [Client guide](docs/native.md#english) | [Design system](docs/design-system.md) | [Report an issue](https://github.com/LunevNF/EGit/issues/new/choose)

## 🤝 Source and contributions

EGit is free for personal and business use under its [own license](LICENSE). You can inspect the code, modify it internally and submit changes to the official repository. The license prohibits selling EGit, charging for access and redistributing unofficial builds, including free copies. Preserve the original author and publisher credits, contacts and donation details in all copies, including forks. Only LunevNF may place or monetize ads in EGit. See sections 4.1 and 4.2.

[Official repository](https://github.com/LunevNF/EGit) | [Releases](https://github.com/LunevNF/EGit/releases) | [License](LICENSE) | [Contributing](CONTRIBUTING.md) | [Security](SECURITY.md)

Issues, commit messages and PRs are welcome in English or Russian.

<a id="support"></a>

<a id="support-egit"></a>

## 💜 Support EGit

**Enjoying EGit? You can support the developer with a donation :)**

**USDT on Ethereum (ERC-20)**. Copy the address or scan the QR code. It contains only the address. Select and verify the asset and network in your wallet before sending.

```text
0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31
```

<img src="docs/media/usdt-erc20.png" width="174" alt="USDT ERC-20 QR">

<p align="center">Developer and publisher <a href="https://github.com/LunevNF">LunevNF</a> | <a href="https://t.me/LNF777">Telegram @LNF777</a></p>

---

<a id="russian"></a>

<p align="center"><img src="crates/gui/icons/icon.png" width="64" alt="EGit"></p>
<h1 align="center">EGit</h1>
<p align="center"><em>С заботой из России</em><br>
EGit можно <strong>бесплатно</strong> использовать в личных и коммерческих проектах.</p>
<p align="center"><strong>Откройте папку проекта и сразу увидите, где есть локальные правки, входящие коммиты и что пора отправить на сервер.</strong><br>Git-клиент для Windows и Linux. Переключайтесь между графическим окном и четырьмя панелями консоли или запускайте TUI по SSH.</p>

<p align="center">
  <a href="https://t.me/LNF777"><img src="docs/media/telegram.svg" height="42" alt="Telegram @LNF777"></a>
  <a href="https://github.com/LunevNF/EGit/releases/latest"><img src="docs/media/windows.svg" height="42" alt="Windows x64 EXE / ZIP"></a>
  <a href="https://github.com/LunevNF/EGit/releases/latest"><img src="docs/media/linux.svg" height="42" alt="Linux x64 DEB / tar.gz"></a>
  <a href="#donate-ru"><img src="docs/media/support-ru.svg" height="42" alt="Поддержать EGit"></a></p>

<p align="center"><a href="#install-ru">Установка</a> | <a href="#gallery-ru">Галерея</a> | <a href="https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/tour.gif">Демо в GIF</a> | <a href="docs/workflows.md#russian">Руководство</a> | <a href="#build-ru">Сборка</a> | <a href="#english">English</a></p>

> 📣 **Пользуетесь EGit?** Буду рад, если расскажете о [проекте](https://github.com/LunevNF/EGit) в статье, рабочем чате или сообществе разработчиков.

[![Дерево проектов и состояние репозиториев](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/projects-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/projects.jpg)

## 🗂️ От папки до коммита

Откройте общую папку и нажмите **Найти вложенные**. Отметьте корень проекта, чтобы работать со связанными репозиториями вместе. **Ctrl+K** открывает поиск по репозиториям и командам.

| Задача | Как сделать |
|---|---|
| 🔎 Разобраться в правках | Нажмите правой кнопкой на папку или репозиторий и выберите [Аудит проекта](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/audit.jpg). Сравните локальные копии, проверьте размеры и правила игнорирования без обращения к серверу. |
| Упорядочить дерево | Раскройте вложенные репозитории прямо в строке родителя. Фильтр исключений скрывает служебные папки только в EGit. Наведите курсор на ошибку, чтобы увидеть причину и исходное сообщение Git. |
| Проверить проект | Нажмите «Извлечь» для выбранных репозиториев. Проверьте входящие, исходящие и активность в других ветках. |
| Найти изменение | Ищите по автору, сообщению, SHA или пути во всей истории. Отметьте A и B для сравнения без переключения веток. |
| Закоммитить часть правок | Откройте «Незакоммиченные изменения» над графом. Добавьте в индекс файлы или отдельные блоки в режиме «Профи». Перед коммитом проверьте индекс. |
| Проверить ветку | Проверьте слияние, скопируйте коммит через cherry-pick или откройте PR/MR на GitHub, GitLab или Forgejo. |

<a id="gallery-ru"></a>

<a id="галерея"></a>

## 🖼️ Галерея

[![Граф коммитов, ветки и файлы в графическом клиенте](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/history-preview.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/history.jpg)

| Сравнение версий | Встроенная консоль |
|---|---|
| [![Сравнение двух ревизий](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/compare-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/compare.jpg) | [![Четыре панели консоли](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/console-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/console.jpg) |
| **55 тем GUI** | **54 темы консоли** |
| [![Тёмные и светлые темы](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/themes-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/themes.jpg) | [![Выбор темы консоли](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/console-themes-thumb.webp)](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/console-themes.jpg) |

[**Все 28 снимков**](docs/media/ru/README.md) | [🎬 Демонстрация в GIF](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/tour.gif) | [Конфликты](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/console-conflicts.jpg) | [Вертикальный экран](https://raw.githubusercontent.com/LunevNF/EGit/15a432abd3ea2a69f06c1d049f385a790da90c09/docs/media/ru/portrait.jpg)

<a id="install-ru"></a>

<a id="установка-и-запуск"></a>

## 🚀 Установка и запуск

Установите Git и выберите один пакет из [последнего релиза](https://github.com/LunevNF/EGit/releases/latest). В разделе Tags лежат архивы исходного кода.

| Платформа | Пакет | Запуск |
|---|---|---|
| Windows x64 | Установщик EXE или переносимый ZIP | Запустите EGit после установки или распакуйте весь ZIP и откройте `egit-gui.exe`. Для окна нужен WebView2. |
| Debian или Ubuntu x64 | `egit_*.deb` | Полный пакет включает графический клиент, консоль и командную строку. |
| Linux x64 по SSH | `egit-terminal_*.deb` | Запустите `egit-tui /путь/к/репозиторию`. Графическая среда и WebKitGTK не требуются. |
| Другие дистрибутивы Linux x64 | Архив tar.gz | Перед распаковкой проверьте [зависимости](docs/linux.md). |

Пакеты без цифровой подписи. Сверьте хеш с `SHA256SUMS`. Не используйте версию 0.1.4 на рабочих копиях из-за риска потери игнорируемых файлов и изменений в индексе. [Установка в Windows](docs/installer.md) | [Установка в Linux](docs/linux-install.md)

<a id="explorer-ru"></a>

**Проводник Windows** — щёлкните правой кнопкой по папке или файлу. В Windows 11 выберите «Показать дополнительные параметры». [Команды меню](docs/shell.md)

**Аккаунты** — OAuth даёт доступ к API сервера. Для клонирования, получения и отправки коммитов настройте SSH или менеджер учётных данных Git. [Настройка](docs/hosting.md)

**Аватары** — если сервер не вернул фото, EGit по умолчанию отправляет хеш почты в Gravatar, в том числе для приватных репозиториев. Это можно отключить в настройках.

<a id="build-ru"></a>

<a id="сборка-из-исходников"></a>

## 🛠️ Сборка из исходников

Установите Rust, Git и [зависимости Tauri](https://v2.tauri.app/start/prerequisites/). Из корня репозитория запустите нужный клиент или тесты.

~~~sh
cargo run --locked -p egit-gui -- . --projects
cargo run --locked -p egit-tui -- .
cargo run --locked --bin egit -- status .
cargo test --workspace --locked
~~~

[Сборка](docs/build.md) | [Клиенты](docs/native.md#russian) | [Дизайн-система](docs/design-system.md) | [Создать задачу](https://github.com/LunevNF/EGit/issues/new/choose)

## 🤝 Исходный код и участие

EGit бесплатен для личного и корпоративного использования. Исходный код доступен для изучения, внутренней доработки и подготовки PR. Продажа, платный доступ и распространение сторонних сборок запрещены. Во всех копиях, включая форки, сохраняйте данные автора и издателя, контакты и реквизиты для донатов. Только LunevNF вправе размещать рекламу в EGit и получать от неё доход. См. пункты 4.1 и 4.2 [лицензии](LICENSE).

[Официальный репозиторий](https://github.com/LunevNF/EGit) | [Выпуски](https://github.com/LunevNF/EGit/releases) | [Лицензия](LICENSE) | [Предложить изменение](CONTRIBUTING.md) | [Безопасность](SECURITY.md)

Задачи, сообщения коммитов и PR можно писать на русском или английском.

<a id="donate-ru"></a>

<a id="поддержать-egit"></a>

## 💜 Поддержать EGit

**Тебе понравился EGit? Ты можешь поддержать автора донатом :)**

**USDT в сети Ethereum (ERC-20)**. Скопируй адрес или отсканируй QR-код. Он содержит только адрес. Перед отправкой проверь монету и сеть в кошельке.

```text
0x589eD486Ba5C290240e60fb3ccaefAFbf2aE0c31
```

<img src="docs/media/usdt-erc20.png" width="174" alt="USDT ERC-20 QR">

<p align="center">Разработчик и издатель <a href="https://github.com/LunevNF">LunevNF</a> | <a href="https://t.me/LNF777">Telegram @LNF777</a></p>
