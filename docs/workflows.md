[English](#english) | [Русский](#russian)

<a id="english"></a>

# EGit workflows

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

[Edit commit](https://raw.githubusercontent.com/LunevNF/EGit/32ce87178cf63385488cb5bdd16c55bc6ed23146/docs/media/edit.jpg) changes the message, author and email. Only the tip of the current branch can also include staged changes. The selected commit must be among the last 300 first-parent commits. The range through HEAD must be linear and unsigned. Active merges, rebases and signing requirements can block editing.

Saving changes the SHA of the edited commit and its descendants. EGit keeps the previous tip under `refs/egit/undo/`. Publishing is a separate confirmation and sends the entire branch, including local commits. Coordinate with collaborators first. EGit checks the expected upstream SHA with `--force-with-lease`. If it changed, inspect the remote history before proceeding.

## Desktop, console and terminal

The GUI, built-in console, standalone terminal and CLI share a Rust core. The **TUI** button switches the current window to the console layout. Use `egit-tui` for an independent terminal session. The desktop layouts adapt to portrait windows and remember the last window position and size.

| Task | EGit window | Standalone terminal |
|---|---|---|
| Find a project | Ctrl+K and search by path or branch | `/` and search terms |
| Pick a theme | Top-right button or Ctrl+K and “Theme”. The GUI has 55 themes and the console has 54. | F7 opens all 54 themes. Use arrows or a number, Enter to apply and Esc to cancel. T cycles themes. |
| Set the default for files and folders | `Ctrl+,` or “Settings” | F6 |
| Compare any two commits | History, mark A and B, then compare. Enter two full SHAs for older revisions. | A and B, X to swap, D for two SHAs, M for a merge parent |
| Stage and commit | Select files and click Stage, or stage a text hunk in Pro | Space for a file, `[` and `]` to select a hunk, U to stage or unstage, C to commit |
| Create a local repository | “Init Git” in a directory without Git | Open the directory, press I and enter the initial branch |
| Cherry-pick or prepare a release | History, branches and Git Flow | G opens Git commands |
| Open PRs, MRs, checks and releases | “Server” | S opens hosting commands |

The interface follows the system language and falls back to English. Choose English, Russian, Simplified Chinese, German, French, Arabic or Spanish in Settings. Use F9 on the standalone terminal home screen. Repository content and server messages keep their original language.

## Branches, reviews and releases

Use the merge preview before integrating branches, inspect the predicted conflicts and resolve individual files in the [conflict editor](https://raw.githubusercontent.com/LunevNF/EGit/32ce87178cf63385488cb5bdd16c55bc6ed23146/docs/media/conflicts.jpg). For Git Flow, create `develop` from `main` first. Finishing a release merges locally and creates a tag. Push the branches and tag before publishing.

## Connect a hosting account

In either window view press Ctrl+K and open “Accounts”. In `egit-tui` press S and choose `login`. Choose GitHub, GitLab or Forgejo, check the permissions and confirm in your browser. Enter the GitHub device code only on GitHub. Run these commands in the CLI.

~~~sh
egit hosting github _ login
egit hosting github _ whoami
~~~

GitHub.com and GitLab.com have built-in public client IDs. For your own server provide its HTTPS address and public client ID. OAuth authorizes the REST API for reviews and releases. Configure SSH or a Git credential helper separately for clone, fetch and push. See [profiles and logout](native.md#hosting-services), [Forgejo build settings](build.md#forgejo-profile-at-build-time) and [provider support](hosting.md).

Use the [server view](https://raw.githubusercontent.com/LunevNF/EGit/32ce87178cf63385488cb5bdd16c55bc6ed23146/docs/media/server.jpg) for pull requests, merge requests, checks and releases. Keep API profiles, Git transport credentials and commit author identity separate. See the [client guide](native.md) for rebase, review and optional AI assistance.

<a id="explorer"></a>

## EGit in File Explorer

Windows setup selects the Explorer menu and desktop shortcut by default on first install. Right-click a file, folder or folder background and open EGit. On Windows 11, first check Show more options.

[![Diagram of the file and folder submenus in Explorer](media/explorer.svg)](shell.md)

- **Folder**. Find nested repositories, create a repository or list projects with changes. **Set as project root** becomes **Remove project root mark** for a marked folder.
- **Folder background**. Right-click empty space and choose **Toggle project root mark** to change the current folder's status.
- **File**. Inspect line authors, compare with HEAD, stage or unstage the file.

Choose the default interface in Settings (`Ctrl+,`). **Use GUI once** and **Use EGit console once** override that choice for one launch. **Open in terminal** starts the standalone terminal.

<a id="russian"></a>

# Работа с EGit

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

Команда [«Изменить коммит»](https://raw.githubusercontent.com/LunevNF/EGit/32ce87178cf63385488cb5bdd16c55bc6ed23146/docs/media/ru/edit.jpg) позволяет изменить сообщение, имя автора и почту. В последний коммит ветки можно также включить изменения из индекса. Выберите один из последних 300 коммитов по первому родителю. В отрезке от него до HEAD не должно быть слияний и подписанных коммитов. Незавершённые операции и обязательная подпись могут блокировать правку.

При сохранении меняются SHA выбранного и последующих коммитов. Прежняя вершина остаётся в `refs/egit/undo/`. Отправка на сервер требует отдельного подтверждения и включает все локальные коммиты ветки. Сначала договоритесь с коллегами. EGit проверяет ожидаемый SHA серверной ветки через `--force-with-lease`. Если ветка изменилась, проверьте её историю.

## Окно EGit и терминал

Графический клиент, встроенная консоль, отдельный терминал и CLI используют общее ядро на Rust. Кнопка **TUI** переключает текущее окно в консольный режим. Для отдельного сеанса запустите `egit-tui`. Обе компоновки окна адаптируются к вертикальному монитору и запоминают размер и положение.

| Задача | Окно EGit | Отдельный терминал |
|---|---|---|
| Сменить тему | В GUI 55 тем. Нажмите кнопку справа вверху или Ctrl+K и «Тема оформления». Во встроенной консоли доступны 54 темы в верхнем списке. | F7 открывает список из 54 тем. Выберите стрелками или введите номер. Enter применяет выбор, Esc отменяет. T переключает темы по очереди. |
| Задать оболочку для запуска и ПКМ | `Ctrl+,` или «Настройки» | F6 |
| Создать репозиторий | «Создать Git» в папке без Git | Открыть папку, нажать I и указать начальную ветку |
| Найти вложенный проект | Ctrl+K, папка и «Найти вложенные» | / и слова из имени, пути или ветки |
| Сравнить произвольные коммиты | «История», поля A/B, выбор родителя | A, B, X для обмена, D для двух SHA, M для родителя |
| Подготовить коммит | Файлы или отдельные блоки в «Профи» | Пробел для файла, в «Профи» [ и ] для блоков, U и C |
| Перенести коммит, выпустить версию | История и ветки, GitFlow | G для команд Git |
| Открыть PR/MR и проверки | Сервер, PR, MR и релизы | S для API хостингов |

EGit выбирает язык системы. Если он не поддерживается, включается английский. В настройках доступны английский, русский, упрощённый китайский, немецкий, французский, арабский и испанский. В терминале нажмите F9. Сообщения сервера и данные репозитория сохраняют исходный язык.

## Ветки, ревью и выпуски

Перед слиянием проверьте прогноз конфликтов. Для отдельных файлов доступен [редактор конфликтов](https://raw.githubusercontent.com/LunevNF/EGit/32ce87178cf63385488cb5bdd16c55bc6ed23146/docs/media/ru/conflicts.jpg). Для Git Flow сначала создайте `develop` от `main`. Завершение релиза выполняет локальное слияние и создаёт тег. Перед публикацией отправьте ветки и тег на сервер.

## Подключить аккаунт

В GUI и встроенной консоли нажмите Ctrl+K -> «Аккаунты» и выберите GitHub, GitLab или Forgejo. В отдельном egit-tui нажмите S -> login. В CLI используйте `egit hosting github _ login`, затем `egit hosting github _ whoami`. Код GitHub вводится на сайте в браузере.

Для GitHub.com и GitLab.com в клиенте уже есть публичные идентификаторы приложений. Для своего сервера укажите HTTPS-адрес и открытый Client ID. Подключение даёт доступ к REST API, включая PR/MR и релизы. Для clone, fetch и push настройте SSH или помощник учётных данных Git. [Профили, хранение и выход](native.md#серверы), [Настройки Forgejo при сборке](build.md#профиль-forgejo-при-сборке).

В разделе [«Сервер»](https://raw.githubusercontent.com/LunevNF/EGit/32ce87178cf63385488cb5bdd16c55bc6ed23146/docs/media/ru/server.jpg) доступны PR, MR, проверки и релизы. Профиль API, доступ Git и автор коммитов настраиваются отдельно. [Руководство](native.md) описывает rebase, ревью и подключение ИИ.

<a id="explorer-ru"></a>

## EGit в Проводнике

При первой установке в Windows меню Проводника и ярлык на рабочем столе включены по умолчанию. Нажмите правой кнопкой на файл, папку или свободное место внутри папки и раскройте EGit. В Windows 11 сначала может понадобиться «Показать дополнительные параметры».

[![Схема подменю EGit для файла и папки](media/ru/explorer.svg)](shell.md)

- **Папка**. Найдите вложенные репозитории, создайте новый или покажите только проекты с правками. У отмеченной папки команда «Сделать корнем проекта» меняется на «Снять метку корня проекта».
- **Фон папки**. Нажмите правой кнопкой на свободное место и выберите «Переключить метку корня проекта».
- **Файл**. Посмотрите авторов строк, сравните с HEAD, добавьте файл в индекс или уберите его оттуда.

Оболочку по умолчанию можно выбрать в настройках (`Ctrl+,`). «Разово в GUI» и «Разово в консоли EGit» действуют только на текущий запуск. «Открыть в терминале» запускает отдельный терминальный клиент.
