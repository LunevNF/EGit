# EGit in file managers and project search

[Русская версия](#русская-версия)

The [interactive prototype](../prototype/shell.html) uses sample paths, states and commits. Open its menu by right-clicking, pressing Shift+F10 or using the overflow button. The folder action also opens the background menu. This Explorer-style prototype installs no OS extension. Only Copy path accesses the system clipboard.

## Choosing an interface in File Explorer

**Open in EGit** uses the default interface selected in Settings (Ctrl+,). **Use GUI once** and **Use EGit console once** open the selected file or folder in the graphical interface or the built-in console for this launch only. **Open in terminal** starts the standalone `egit-tui` program. None of these commands changes your saved preference.

## Three walkthroughs

1. Open blame for `session.ts`, select line one, return to a nearby local change and inspect its diff. Stage it and close the window. The row stays marked until reload.
2. Search inside `tools`, filter by `release` and open `sdk`. Scan the entire Orbit tree for `orbit-api`. Two matching repositories should have distinct paths and branches.
3. Right-click the background at the `orbit-api` root. Open folder history and a commit, go back and launch the desktop or terminal prototype. Check that the entire nested path transfers. Each prototype keeps separate mock indexes, commits and filters.

## Menu design

Group commands under EGit. Easy prioritizes three or four common actions and opening the client. Pro allows per-object favorites. Hide unavailable actions and fall back to Open when state is unknown. A compact EGit palette carries the same selection where submenus are unavailable.

| Selection | Easy | Additional Pro actions |
|---|---|---|
| Tracked file | History across renames, blame, compare with HEAD, prepare commit | Compare with index or branch, range history, permanent line link, restore into another file |
| New file | Preview and stage | Explain ignore rules and propose a .gitignore change |
| Folder inside Git | Path history, local changes, nested repositories, GUI or terminal | Compare branches for this directory, create a review worktree |
| Repository root or background | Open, changes, current PR or MR, nested projects | Resume interrupted work, choose branch, Git Flow |
| Folder without Git | Discover children, add scan root, clone here | Preview initialization after checking parents and nested repositories |
| Multiple files | Summary and diff per repository | Stage selected hunks per worktree |

The file manager supplies a path. Choose lines inside EGit. Use [git blame](https://git-scm.com/docs/git-blame) for authorship and [git log -L](https://git-scm.com/docs/git-log) for block history. `--follow` works on a single file and rename detection is heuristic. Show binary sizes, versions and export. Distinguish entering a submodule from reviewing its parent gitlink. Review writes, network operations and bulk actions with the exact worktree, branch and scope. Verify line positions before linking to HEAD.

## OS adapters

| Environment | Intended behavior and limitations |
|---|---|
| Windows 11 | [IExplorerCommand and package registration](https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/integrate-packaged-app-with-file-explorer) with `windows.fileExplorerContextMenus` for `*`, `Directory` and `Directory\Background`. Implement EnumSubCommands and consider sparse package identity for Win32. Test selection, background and upgrade registration on each architecture. Windows controls placement. |
| macOS, deferred | Start with [Finder Quick Actions](https://support.apple.com/guide/automator/create-workflows-aut7cac58839/mac). Evaluate [Finder Sync](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Finder.html) only for user-enabled synchronized roots. Select the folder when background actions are unavailable. |
| GNOME Files | Use [Nautilus.MenuProvider](https://gnome.pages.gitlab.gnome.org/nautilus/iface.MenuProvider.html) with get_file_items and get_background_items. Package the matching API extension separately and exclude virtual URIs. |
| KDE Dolphin | Use [Service Menus](https://develop.kde.org/docs/apps/dolphin/service-menus/) with X-KDE-Submenu and MIME filters. Forward selections through static commands and test background support by version. |
| Other managers, portable and sandboxed builds | Offer the palette, drag and drop and CLI. Report actual host integration and provide install and removal controls. |

Opening a menu reads a local snapshot only. Keep Git, scans, network and AI out of the handler. Fall back to the palette when the snapshot is unavailable. Pass object type, local paths and an allowed action ID as process arguments or through private per-user IPC. Avoid shell interpolation. Recheck worktree scope and state before writing. Treat spaces, punctuation and leading hyphens literally with `--literal-pathspecs` and `--` where supported. Discovery of untrusted repositories must skip hooks, filters and external diffs and leave `safe.directory` untouched.

## Index and navigation

1. Add roots in settings. Ctrl+K searches the local index. An optional OS shortcut opens the same list. Rank exact names, paths and branches using pins and recency. Show path, branch, status and last check, including distinguishing paths for duplicates. Remove credentials from cached remote URLs.
2. Return batches while descending below repository roots. Skip Git internals, configurable dependency caches and build folders. Ignored paths can contain independent projects. Recognize [gitfiles and bare repositories](https://git-scm.com/docs/gitrepository-layout). Avoid recursive traversal of external gitfile targets.
3. Validate trusted candidates with [git rev-parse](https://git-scm.com/docs/git-rev-parse), using `--show-toplevel`, `--absolute-git-dir`, `--git-common-dir` and `--is-bare-repository` where appropriate. Exclude accidental parent matches. Group linked worktrees by common Git directory and keep states separate. A shared remote URL does not establish identity. Distinguish bare refs and history, empty repositories, broken gitfiles, access denial, detached HEAD and unavailable drives.
4. Bound concurrency per volume, support cancellation and partial results, skip links and junctions by default and deduplicate by file ID. Require explicit network roots. Retain offline entries. Coalesce filesystem events and reconcile subtrees after event loss. Prioritize active and visible projects, mark stale data and avoid global background fetches.
5. On a shell launch find the nearest ancestor root first. Search descendants only on request. Show scope choices for nested repositories. Restore query, position and workspace. Reuse an existing window where possible and preserve other projects' drafts.

## Native acceptance

Measure p50 and p95 across 30 runs on a local SSD with 1,000 repositories and 100,000 directories. Record machine and cache state. Targets are 30 ms p95 added menu latency, 80 ms p95 for a warm lookup and 500 ms to cancel local scanning. Record cold time to first result, completion, skipped items and reasons. Test responsiveness with a disconnected network drive.

On each OS test installation, updates, removal, fresh and running clients, files, folders, background, multiple paths and disabled integration. Include three nesting levels, duplicate clone names, submodules, linked worktrees, bare repositories, deleted folders, link cycles, Unicode, long paths, permission errors, branch changes during menu display and expired snapshots. Compare discovered paths with a known set. Verify zero writes to adjacent worktrees.

## Русская версия

# EGit в файловом менеджере и быстрый поиск проектов

В [интерактивном макете](../prototype/shell.html) все пути, состояния и коммиты демонстрационные. Меню открывается по ПКМ, Shift+F10 или кнопкой с многоточием. Меню фона доступно также через «EGit для папки». Пример использует компоновку Проводника. Он не регистрирует расширение в ОС. Только явная команда «Копировать путь» обращается к системному буферу обмена.

## Выбор интерфейса в Проводнике

«Открыть в EGit» использует интерфейс, выбранный в настройках (Ctrl+,). «Разово в GUI» открывает выбранный файл или папку в графическом интерфейсе, а «Разово в консоли EGit» во встроенной консоли. Выбор действует только на этот запуск. «Открыть в терминале» запускает отдельную программу `egit-tui`. Все эти команды сохраняют настройку по умолчанию.

## Три сценария проверки

1. Для session.ts выбрать «Кто менял строки», первую строку, вернуться стрелкой к соседней локальной правке и открыть diff. Нажать «Добавить в индекс», закрыть окно. Метка остаётся в строке до перезагрузки страницы.
2. Для tools выбрать «Найти репозитории внутри». Отфильтровать по release, перейти в sdk. Для всего дерева Orbit нажать «Найти все Git», ввести orbit-api. Видны два одноимённых репозитория с разными путями и ветками.
3. Открыть меню на свободном фоне корня orbit-api, затем историю папки и коммит. Вернуться и открыть в клиенте или консоли. Путь передаётся целиком, включая вложенные каталоги. Индекс, коммиты и фильтры в каждом макете демонстрационные и независимы.

## Проект команд

Один пункт EGit объединяет команды. В лёгком режиме вверху 3–4 наиболее частых действия, ниже переход в клиент. В профи можно закрепить свои команды по типу объекта. Недоступные действия скрываются, при неизвестном состоянии показывается универсальная команда открытия. Если оболочка не поддерживает вложенные пункты, команда вызывает компактную палитру EGit с тем же контекстом.

| Объект | Лёгкий режим | Дополнительно в профи |
|---|---|---|
| Отслеживаемый файл | История с переименованиями, авторы строк, сравнение с HEAD, подготовка коммита | Diff с индексом или веткой, история диапазона, ссылка на строки конкретной ревизии, восстановление версии в отдельный файл |
| Новый файл | Просмотр, добавить в индекс | Проверить правило игнорирования, предложить правку .gitignore |
| Папка внутри Git | История пути, изменения внутри папки, поиск вложенных Git, открыть в GUI/TUI | Сравнить ветки по каталогу, создать worktree для PR/MR |
| Корень Git или фон | Открыть, изменения, текущий PR/MR, вложенные проекты | Продолжить прерванную операцию в клиенте, выбор ветки, Git Flow |
| Папка без Git | Найти вложенные, добавить корень поиска, клонировать сюда | Предпросмотр инициализации с проверкой родителя и вложенных репозиториев |
| Несколько файлов | Сводка и diff по репозиториям | Выбрать фрагменты для индекса отдельно в каждом worktree |

При выборе файла оболочка знает путь. Номер строки пользователь выбирает уже в просмотрщике EGit. Для последнего автора строки используется [git blame](https://git-scm.com/docs/git-blame), для эволюции блока — [git log -L](https://git-scm.com/docs/git-log). История с --follow применима к одному файлу, определение переименования эвристическое. Для бинарных данных показываются размер, версии, экспорт. У подмодуля явно разделены переход внутрь и просмотр смены gitlink у родителя. Операции записи, сетевые действия и массовые изменения требуют просмотра в клиенте с указанием рабочей копии, ветки и области действия. Для неподтверждённой версии файла нельзя формировать ссылку с ложным номером строки в HEAD.

## Адаптеры ОС

| Среда | Механизм и границы поддержки |
|---|---|
| Windows 11 | [IExplorerCommand и регистрация в пакете](https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/integrate-packaged-app-with-file-explorer) с windows.fileExplorerContextMenus для *, Directory и Directory\Background. Реализовать EnumSubCommands. Для отдельного Win32-инсталлятора предусмотреть sparse package для идентичности. На каждой архитектуре проверить выбранный объект, фон и повторную регистрацию после обновления. Позицию пункта задаёт ОС. |
| macOS | Начать с [Quick Action для Finder](https://support.apple.com/guide/automator/create-workflows-aut7cac58839/mac) для выбранных файлов и папок. [Finder Sync](https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Finder.html) оценивать отдельно для синхронизируемых каталогов, с включением пользователем и списком наблюдаемых корней. Вариант применим только в границах назначения расширения. Глобальное подменю на фоне не гарантируется. Если фон недоступен, выбрать саму папку. |
| GNOME Files | [Nautilus.MenuProvider](https://gnome.pages.gitlab.gnome.org/nautilus/iface.MenuProvider.html) с get_file_items и get_background_items. Расширение поставлять отдельно для поддерживаемой версии API, фильтровать виртуальные URI. |
| KDE Dolphin | [Service Menu](https://develop.kde.org/docs/apps/dolphin/service-menus/) с X-KDE-Submenu и MIME-фильтрами. Статические команды передают выделение в клиент. Доступность на фоне проверить отдельно по версии Dolphin. |
| Другие менеджеры, portable, изолированные пакеты | Выбор пути из палитры, перетаскивание и CLI. В настройках отображать фактическое состояние адаптера, установку и удаление интеграции. Не обещать системный пункт без установки на хосте. |

В обработчике меню допускается только локальный снимок доступных команд. Не запускать Git, рекурсивный обход, сеть и ИИ при раскрытии меню. Если снимок не готов, открыть палитру. При выполнении адаптер передаёт тип объекта, список локальных путей и идентификатор разрешённого действия клиенту текущего пользователя через аргументы процесса или приватный IPC. Без конкатенации shell-команд. Приложение повторно проверяет границы worktree и актуальность состояния перед записью. Пути с дефисом, пробелами и спецсимволами должны трактоваться буквально. Для pathspec применять --literal-pathspecs и разделитель -- в поддерживаемых командах. Для неизвестных репозиториев сначала только обнаружение, без исполнения пользовательских hooks, фильтров, внешних diff и без автоматического изменения safe.directory.

## Индекс и быстрый переход

1. В настройках пользователь добавляет корни. Поиск по Ctrl+K использует локальный индекс. Опциональная глобальная клавиша вызывает тот же список вне клиента при поддержке ОС. Предлагать точное имя, затем совпадения пути и ветки с поправкой на закрепление и недавнее использование. В результате всегда видны путь, ветка, состояние, время последней проверки. Дубли имён различаются путём. Для remote сохранять только очищенный адрес без учётных данных.
2. На первом проходе отдавать результаты порциями, продолжая обход ниже найденного корня. Пропускать содержимое .git, кэши зависимостей и каталоги сборки по изменяемому списку. Не отбрасывать весь .gitignore, там бывают независимые проекты. Учитывать [gitfile и репозитории без рабочей копии](https://git-scm.com/docs/gitrepository-layout). Gitfile может указывать за пределы дерева. При обнаружении не обходить эту цель рекурсивно.
3. Для доверенных кандидатов подтверждать [git rev-parse](https://git-scm.com/docs/git-rev-parse) с --show-toplevel, --absolute-git-dir, --git-common-dir и --is-bare-repository согласно типу. Сначала проверить, что найден именно кандидат, а не внешний родитель. Группировать связанные worktree по общей директории Git, хранить их статусы отдельно. Не сливать клоны по URL. Для bare доступны история и ссылки. Для пустого репозитория нет коммитов. Неразрешённый gitfile, отказ доступа, detached HEAD и недоступный том получают отдельные статусы.
4. Ограничить параллелизм на том, поддержать отмену и частичный результат. Не следовать по симлинкам и junction по умолчанию, исключать повторные посещения по файловому идентификатору. Сетевые корни подключать явно. Запись об отключённом диске сохраняется. Локальный индекс обновляется по событиям с объединением всплесков. При потере событий запланировать сверку поддерева. Сначала проверять активный и видимые проекты. Отдельно показывать устаревшие данные. Не выполнять fetch у всех клонов в фоне.
5. Переход из ПКМ сначала ищет ближайший корень по предкам. Поиск потомков запускается по отдельной команде. Если есть родительский и вложенный Git, явно показывать выбранный путь и возможность смены области. Палитра запоминает запрос, позицию и последнюю рабочую область. При повторном запуске активируется существующее окно с нужным worktree, незавершённый ввод в другом проекте сохраняется.

## Приёмка нативной версии

Целевые бюджеты подлежат измерению. На локальном SSD для 1 000 репозиториев, 100 000 каталогов и 30 запусков записывать p50/p95, конфигурацию машины и холодный или прогретый кэш. Вклад адаптера в открытие меню p95 до 30 мс, выдача из готового индекса p95 до 80 мс, отмена обхода локального диска до 500 мс. По холодному проходу измерять время до первого результата, до полного списка, число пропусков и причину каждого. Отдельная проверка недоступного сетевого диска должна подтвердить отзывчивость интерфейса.

Для каждой ОС проверить установку, обновление и удаление обработчика, открытие из нового и работающего приложения, выбор файла, папки, фона, нескольких путей и отключённую интеграцию. В наборе данных нужны вложенные проекты трёх уровней, одноимённые клоны, submodule, linked worktree, bare, удалённая папка, цикл ссылок, Unicode и длинные пути, отказ доступа, смена ветки при открытом меню и истёкший снимок. Сравнить полученное множество путей с эталоном. Ни одна запись не должна выполняться в соседней рабочей копии.
