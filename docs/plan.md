# EGit product and engineering plan

[Русская версия](#русская-версия)

A developer remembers preparing a release in an SDK project but has forgotten the drive and parent directory. Opening the palette from another app and typing `sdk release` should reveal the path, branch and age of the last status check. Enter should restore the file and line without changing the Git checkout.

## Current implementation

See [native features and limits](native.md), [builds](build.md) and [live acceptance](acceptance.md). The following milestones overlap. Their exit criteria describe work to verify.

- GUI and terminal clients share the Rust core, SQLite catalog, commit graph, comparisons, Git Flow, hunk staging, synchronization, worktrees and blame.
- GitHub.com, GitLab.com and Forgejo support OAuth, tokens and inline review. Write tests used dedicated repositories. Windows credential persistence was verified through the CLI. Linux desktop keyring tests and full pagination remain.
- History shows up to 300 nodes and accepts two full commit IDs. Further work covers paging with continuous lanes, merge-base comparisons, cancellation and streaming large patches.
- Text conflict editing, merge-preserving rebase, autosquash and interactive planning for linear histories are available. Arbitrary line selection and bisect are planned.
- Manual package builds exist. Native menu, installation, signing and update tests remain. Windows and Linux take priority. macOS is deferred.

## 1. Workspace

Keep Easy and Pro independent of the GUI or terminal choice. Identify context by worktree, branch or detached HEAD, revision, path and selection. If HEAD moves externally, show the new tip and preserve the previous snapshot for comparison.

| Task | Easy | Pro |
|---|---|---|
| Start | Open, clone, suggest next step or branch from develop | Multiple worktrees, remotes, base and tracked upstream |
| Changes | Select files, inspect commit, push and open a request | Stage lines or hunks, amend, fixup, stash, compare index and worktree |
| History | Graph, authors, comparison, cherry-pick and revert | Revision ranges, bisect, reflog, signed tags and interactive rebase |
| Recovery | Explain failure, safe continuation and effects of aborting | Base, ours and theirs, sequencer queue and redacted Git log |
| Release | Guided feature, release and hotfix steps with checks | Prefixes, back-merges, transfer order and tag policies |

The target default for new profiles is Easy. Search should explain hidden commands and offer a mode switch. Preserve drafts, filters, selection and comparisons across modes. Apply the same permissions, branch protections and data-loss checks in both.

### Search and navigation

- Let users select roots and exclusions without an account. Show scan progress, partial results, skipped paths and cancellation. See [discovery and shell integration](shell.md).
- Check OS conflicts before assigning a global shortcut. Use Ctrl/Cmd+K in the window and `/` in the terminal. Match words across slash styles, names, paths, branches and remote aliases. Planned filters include `dirty`, `ahead`, `pr:mine`, `ci:failed` and `worktree`. Mark unreachable server data unknown. Rank by match, pins and recency. Show distinguishing paths before opening duplicate names.
- Use working sets for releases, changes and incoming reviews. Restore query, cursor and scroll on return. Keep drafts per project. Preview group fetch targets and offer cancellation. Exclude bulk worktree writes from the MVP.
- Keep graph and inspector together at 1366 by 768. On smaller screens move projects to the palette, then use a separate details view. Preserve the diff during search and offer a sortable table for large sets.
- The terminal has four panes with one active focus. Use keys 1 through 4, Tab, mouse, arrows, Enter, Space and Esc. Collapse secondary columns at 100 by 30 and prioritize the active pane at 80 by 24. Ratatui offers 24 themes including Cyber, Matrix and two monochrome choices. T cycles and F7 opens the list. Test true color, 16 colors, keyboard-only use, Unicode, SSH and terminal restoration. Provide text cues for every status.

### History in both clients

Build lanes from parent IDs. Keep full object IDs, topological order and active lanes across pages. Avoid false edges through filtered commits and distinguish shallow boundaries from roots. Selecting A and B must leave HEAD, files, stash and index unchanged.

Use [git diff A B](https://git-scm.com/docs/git-diff) for endpoint comparisons. Label merge-base review separately. Allow merge-parent selection. Test identical trees, renames, binaries, mode changes, submodules, LFS, missing objects and interrupted loads. The prototype uses small text samples. Native clients should stream Git patches and restore filters, IDs, file, position and draft on return.

### Creating and publishing projects

The [provider plan](hosting.md) covers profiles, local initialization, the first push, refusals, reviews, CI and releases. Exercise the same flow by mouse in the GUI and keyboard in the terminal for every adapter.

## 2. Git Flow

Store a local repository profile. Suggest conventions such as `main`, `develop`, `feature/*`, `release/*`, `hotfix/*` and `v*` tags from observed branches. Support trunk-based and custom workflows. Creating develop requires a decision.

1. **Feature.** Check base and origin. For pending edits offer a [worktree](https://git-scm.com/docs/git-worktree), an explicit stash listing included files, or cancel. Branch, choose lines, inspect staged diff and commit. Preview remote, branch and push size. Draft a PR or MR to develop with changes and tests.
2. **Review.** Query capabilities in Forgejo, GitLab and GitHub. Show current merge base, commits and diff per source and target. Keep the draft when changing target. Show CI, approvals, discussions, conflicts and next action separately. Link to the server for missing permissions. Recheck SHA before merging. Review another branch without disturbing the current checkout.
3. **Release.** Branch `release/X.Y.Z` from develop. Verify version and tag uniqueness, prepare notes since the previous tag and run CI. Open a request to main. Fetch the actual merged SHA including squash results. Tag it under project policy. Verify builds, artifacts and publication. Prepare a back-merge to develop after checking for existing fixes. Delete the branch only through a separate verified action.
4. **Hotfix.** Start from confirmed production. If main advanced, select the release point explicitly. Offer transfers to develop and each active release branch. Report each destination separately.
5. **Cherry-pick.** Confirm ordered commits, target worktree, duplicate patches and mainline for merges. Preview conflicts in isolation. Show step, base, ours, theirs, result and tests. Allow continue, deliberate skip or abort. Test a conflict on the second of three commits followed by restart and completion without duplicates.

Plan, verify, execute, wait for input or server, reconcile, then finish. Persist operation ID, expected refs, server objects and last confirmed step. After a timeout match request by server, project, branch pair and SHA. Stop on ambiguity. Check existing tags and artifact hashes before restarting. Offer revert for published changes. Promise local recovery only from a verified snapshot including explicitly saved untracked files. Label irreversible actions.

## 3. Architecture

Use Rust for the core and CLI, Ratatui with crossterm for the terminal, and Tauri 2 for the GUI. The original plan proposed TypeScript. The current web interface uses JavaScript. Evaluate WebView rendering of long graphs and large diffs, keyboard access and IME. If needed, compare Avalonia with an external core process for IPC cost, package size and rendering. The HTML prototype validates navigation and layout.

| Module | Responsibility |
|---|---|
| Catalog | Per-user SQLite index of roots, volume IDs, shared Git directories, worktrees, timestamps and aliases. Keep rebuildable search data separate from drafts. |
| Git | Invoke system Git with argument arrays. Use porcelain v2 with NUL separators and literal paths. Plan cancellable streams and limits for binary and large files. |
| Operations | Typed plan, execute, resume and abort requests. Lock shared refs and worktree indexes. Recheck HEAD, index and files before writes because external tools can intervene. |
| Providers | REST adapters, pagination, rate limits and system credential storage. Use Git Credential Manager or an SSH agent for transport. Redact URLs in logs. |
| Integration | CLI, palette and context menus. Restrict local IPC to the current user, validate version, command and path, and forward new launches to the active window. Keep terminal operation independent. |
| Views | Shared commands, localization, themes and shortcuts. Virtualize the graph, cache visible rows, page history and mark stale results during refresh. |

Discovery grants no trust. Read metadata only until explicit opening. Retain Git ownership checks, surface hooks and credential prompts for trusted repositories, exclude diffs from telemetry and explain incompatible Git versions.

### Optional AI

Keep AI off by default. A provider receives a task, approved excerpts, context limit and cancellation signal. Local endpoints or selected remote APIs return editable text with line references. Begin with staged commit messages, request summaries, conflict explanations and release notes. Show the endpoint, files and exact payload before sending. Filter secrets and blocked paths, allow line exclusions and honor organization-wide remote bans. Treat repository text as data. Give the model no shell, write or publication access. Keep drafts in the editor and preserve manual operation after provider failure.

## 4. Installation and one-click releases

Bundle GUI, TUI and CLI. Consider a separate terminal archive for machines without graphics.

| Platform | Target package and clean-machine checks |
|---|---|
| Windows x64 | Signed per-user installer. Verify WebView2, Git, PATH, Explorer and uninstall cleanup. |
| Linux x64 | AppImage and DEB targets. Verify WebKitGTK, terminal, X11, Wayland, Dolphin and Nautilus where available. |
| macOS arm64 and x64, deferred | Signed, notarized DMGs. Check Gatekeeper, Finder, CLI and updates. |

Detect Git and version at startup. Offer installation through the OS with consent. Keep context menu, palette startup and PATH choices independent. Remove only EGit registrations on uninstall. Preserve clones. Verify stable and preview updates before replacement. See [Tauri distribution](https://v2.tauri.app/distribute/).

The target [Forgejo Actions](https://forgejo.org/docs/latest/user/actions/reference/#onworkflow_dispatch) workflow accepts version, channel and reviewed SHA from EGit or Forgejo. Protect trusted workflow revisions and isolate signing from pull requests.

1. Verify permissions, version, protected ref, concurrent runs and runner readiness. Record source SHA and tool versions.
2. Test and package selected systems in parallel from one SHA. Verify signatures, install, launch both clients, upgrade and uninstall in disposable environments.
3. Record source SHA, versions, sizes, SHA256SUMS, signatures and dependencies. Create a draft release, download each file and compare it.
4. Publish only after all checks pass. Update the signed channel last. On failure keep the draft, preserve the previous channel and retry missing steps. Withdraw faulty releases and offer the last verified build.

Validate Forgejo version, Actions, trusted runners, signing credentials and eventual Apple notarization before release. The prototype provisions none of these.

## 5. Milestones and exit criteria

| Stage | Required evidence |
|---|---|
| 0. Prototypes and discovery CLI | Three interactive prototypes distinguish nested duplicate names. README documents checks. |
| 1. Index, navigation, status, history and diff | Reproducible clean startup, parity with Git on shared fixtures and read-only search. |
| 2. Daily Git work and shell integration | Test clone, fetch, line staging, commit, branch, stash, push, pull and recovery under interruption. Preserve edits and context across menu installation and removal. |
| 3. Collaboration | Exercise Forgejo, GitLab and GitHub requests, Git Flow, worktrees, conflicts and transfers. Include access denial, timeout, competing pushes and restart. |
| 4. Distribution | Verify signed installation, updates and downloaded artifacts. A failed runner blocks partial publication. |
| 5. Extensions | Test optional AI, privacy, offline operation, bulk actions, bisect, advanced rebase and comparative usability. |

See the [comparison methodology](alternatives.md). Review naming before promotion because [Eclipse EGit](https://projects.eclipse.org/projects/technology.egit) exists. Proposed identifiers are MySoft.EGit for packages and MySoft EGit in catalogs. Retain the repository name.

## Русская версия

# EGit - продуктовый и инженерный план

**Главная проверка** — разработчик помнит «sdk, где я готовил релиз», но забыл диск и имя родительского каталога. Из любого приложения он вызывает палитру, вводит `sdk release`, видит полный путь, текущую ветку и давность статуса. Enter возвращает его к файлу и строке. Открытие результата ничего не переключает в самом Git.

## Состояние реализации

[Рабочий клиент и его ограничения](native.md), [Сборка](build.md). Функции этапов реализуются параллельно. Критерии приёмки ниже остаются условиями завершения этапов.

* Ядро, SQLite, граф, сравнение, GitFlow, staging отдельных блоков, команды синхронизации, worktree и blame уже подключены к GUI и TUI.
* Есть OAuth и персональные токены. [Приёмка записи](acceptance.md) проведена для Forgejo, GitLab.com и GitHub.com. Остаются пагинация списков и хранилища секретов ОС. Построчное ревью реализовано для трёх платформ.
* В истории отображаются 300 вершин. Допускается ввод пары полных SHA. Остаются постраничная выдача с непрерывными линиями графа, сравнение от базы, отмена долгих команд и потоковый показ больших патчей.
* Есть встроенный редактор текстовых конфликтов, rebase с сохранением слияний и autosquash, интерактивный план для линейной истории. Выбор произвольных строк и bisect остаются в плане.
* Для переносимых сборок есть ручной workflow. Нужны независимые запуски на каждой ОС, проверка меню, установщиков, подписей и обновлений.

## 1. Рабочее место

Предлагаю один клиент, общую модель команд и два независимых способа отображения. Настройка «Лёгкий / Профи» не зависит от выбора GUI или TUI. Идентификатор контекста включает конкретную рабочую копию, ветку или detached HEAD, ревизию, путь и выбранный фрагмент. При внешнем изменении HEAD показываем новую вершину и сохраняем старый снимок для сравнения.

| Задача | Лёгкий | Профи |
|---|---|---|
| Начать работу | Следующий шаг, открыть, клонировать, задача от develop | Несколько рабочих деревьев, remotes, текущая база, tracked upstream |
| Изменения | Выбор файлов, понятный итог коммита, отправка и PR | Подготовка строк и блоков, amend, fixup, stash, сравнение индекса и рабочей копии |
| История | Граф, кто менял, сравнить, перенести, вернуть | Диапазон ревизий, bisect, reflog, подписанные теги, интерактивный rebase |
| Сбой | Причина, безопасное продолжение, отмена с описанием последствий | Базовая, наша и входящая версии, очередь sequencer, полный журнал Git с удалением секретов |
| Выпуск | Мастер задачи, релиза или hotfix, целевая ветка и обязательные проверки | Редактируемые правила префиксов, обратное слияние, порядок переносов и политика тегов |

Лёгкий режим по умолчанию для нового профиля. Скрытые команды находятся через поиск с пояснением и переходом в Профи. Для обоих режимов одинаковы проверки прав, риска потери данных и запрет обхода защиты веток. Смена режима сохраняет ввод, фильтры, выделение и открытые сравнения.

### Поиск и навигация

- Первый запуск предлагает выбрать корни. Никакого обязательного аккаунта. Добавление следующего диска и исключений доступно из каталога. Видны текущая папка обхода, частичный результат, пропуски и отмена. [Подробности индексатора и ПКМ](shell.md).
- Глобальная комбинация настраивается после проверки конфликтов ОС. В окне Ctrl/Cmd+K, в TUI — /. Ввод со смешанными слешами, разбиение на слова, поиск по имени, пути, ветке и псевдониму remote. Далее фильтры `dirty`, `ahead`, `pr:mine`, `ci:failed`, `worktree`. Недоступный сервер даёт «неизвестно». Результаты ранжировать по точности совпадения, закреплению и давности открытия. Для одинаковых имён показывать различающую часть пути до подтверждения.
- Не создавать вкладку для каждого посещения. Рабочие наборы «Релиз», «Мои изменения», «Ждут ревью» содержат реальные пути. Переход назад восстанавливает запрос, курсор и прокрутку. Переключение между проектами сохраняет черновики раздельно. Для группового fetch показывать цели и отмену. Массовое изменение рабочих деревьев исключить из MVP.
- В GUI при 1366×768 оставляем граф и инспектор рядом. На узком окне прячем список проектов за палитрой, затем открываем детали отдельно. По сравнению с таблицей проектов на стартовом экране такой вариант сохраняет открытый diff во время поиска. Отдельная таблица нужна для сортировки больших наборов.
- В терминале четыре панели, одна активна. 1–4, Tab, мышь, стрелки, Enter, Space и Esc. При 100×30 сворачивать вторичные колонки, на 80×24 показывать активную панель и строку переключения. Темы «Кибер», «Матрица», светлая и тёмная монохромные. Все состояния различимы по тексту и знакам. Проверять truecolor, 16 цветов, отключённую мышь, Unicode, SSH и восстановление терминала после выхода.

### История в обеих оболочках

Граф строится по связям родительских коммитов. В нативной версии хранить полные OID, выдавать строки в топологическом порядке страницами, сохранять активные линии на границе страниц. Если поиск скрывает вершину, не рисовать ложную связь. При shallow clone отличать недоступного родителя от корня. Выбор A и B фиксируется по OID и не меняет HEAD, рабочие файлы, stash или индекс.

Прямое сравнение деревьев соответствует [git diff A B](https://git-scm.com/docs/git-diff). Сравнение от общей базы для ревью должно быть отдельной явно подписанной командой. Для merge дать выбор родителя. Отдельно проверять одинаковые деревья, переименования, бинарные объекты, режимы файлов, подмодули, LFS, отсутствующие объекты и прерванную загрузку. Текстовый алгоритм прототипа предназначен для маленьких примеров. В приложении получать патчи от Git потоково. Проверять, что после возврата сохраняются фильтр, выбранные OID, текущий файл, позиция и черновик.

### Создание и публикация

[Единый план GitHub, Forgejo и GitLab](hosting.md) распространяется на обе оболочки, включая настройки профилей, локальную инициализацию, первый push, разбор отказов, ревью, CI и выпуск. Для каждого адаптера приёмка требует пройти один сценарий мышью в GUI и с клавиатуры в TUI.

## 2. Git Flow как последовательность проверяемых шагов

Храним локальный профиль репозитория. Пример — main, develop, feature/*, release/*, hotfix/*, теги v*. По существующим веткам только предлагаем профиль. Поддерживаем trunk-based и произвольные имена. Не создаём develop автоматически.

1. **Задача.** Проверить базу и актуальность origin. При незавершённых правках предложить отдельный [worktree](https://git-scm.com/docs/git-worktree), явный stash с перечнем включённых файлов или отмену. Создать ветку, выбрать строки, показать diff индекса, выполнить commit. Перед push показать remote, имя и объём. Черновик PR/MR в develop с описанием изменений и тестов.
2. **Ревью.** Forgejo первым, далее GitLab и GitHub. Адаптеры сообщают возможности сервера. Для каждой пары source/target показывать актуальный merge base, коммиты и diff. Сохранять текст при смене цели. Раздельно вывести CI, обязательные одобрения, обсуждения, конфликт и доступное действие. При отсутствии прав дать ссылку. Перед слиянием сверить SHA. Для просмотра чужой ветки не менять текущую копию.
3. **Релиз.** От develop создать release/X.Y.Z. Проверить уникальность версии и тега, подготовить changelog с последнего тега, прогнать CI. PR в main. После принятия получить фактический SHA результата, включая squash. На нём создать тег по политике проекта. Запустить сборку, проверить артефакты и публикацию. Подготовить обратный PR в develop с проверкой уже попавших исправлений. Ветку удалять только отдельным действием после сверки.
4. **Hotfix.** База — подтверждённая production-ревизия. Если main ушла вперёд, явно выбрать точку выпуска. После патча предложить перенос в develop и каждую активную release-ветку. Показывать результат отдельно по целям.
5. **Cherry-pick.** Из графа выбрать упорядоченный набор и целевое дерево. Проверить наличие патчей и родителей merge-коммитов, запросить mainline при необходимости. Оценить конфликт на изолированной копии. При конфликте показать номер шага, base/ours/theirs, результат и тесты. Продолжить, осознанно пропустить или прервать. Пример проверки — конфликт на втором из трёх коммитов, перезапуск клиента и завершение без дублей.

Каждая запись проходит состояния «план -> проверено -> выполняется -> ожидание пользователя или сервера -> сверка -> завершено». Запоминаем id операции, ожидаемые refs, объекты сервера и последний подтверждённый шаг. После тайм-аута создания PR ищем совпадение по серверу, репозиторию, исходной и целевой веткам и SHA. При неоднозначности останавливаемся. Повторный запуск выпуска сверяет тег и хеши пакетов. Для опубликованной истории предлагаем revert. Локальное восстановление обещаем только при наличии проверенного снимка, включая явно сохранённые untracked-файлы. Отдельно показываем необратимые шаги.

## 3. Архитектура MVP

Предлагаемый стек подлежит проверке на трёх ОС до закрепления. Rust для ядра и CLI, Ratatui + crossterm для терминала, Tauri 2 + TypeScript для GUI. Один контракт команд и событий. Альтернатива для GUI — Avalonia с отдельным процессом ядра. Сначала проверить WebView на длинном графе, доступности с клавиатуры, IME и больших diff. При провале сравнить стоимость IPC, размер пакетов и качество рендера в Avalonia. HTML-прототип проверяет навигацию и компоновку.

| Модуль | Граница ответственности |
|---|---|
| catalog | SQLite в профиле пользователя. Корни, идентификаторы томов, common git dir, рабочие копии, время последнего наблюдения, алиасы и локальный полнотекстовый поиск. Перестраиваемый индекс отдельно от черновиков |
| git | Системный Git как источник семантики. Команды аргументами без shell. Для статуса porcelain v2 -z, для путей явное разделение аргументов и literal pathspec. Потоковый log и diff, отмена, лимиты бинарных и крупных файлов |
| operations | Типизированные запросы Plan, Execute, Resume, Abort. Блокировки на общие refs и конкретный индекс. Повторная сверка HEAD, index и файлов перед записью. Внешний Git может изменить состояние в любой момент |
| providers | REST-адаптеры, пагинация и лимиты. Ключи и токены в системном хранилище, Git Credential Manager или SSH agent для транспорта. Никаких токенов в URL журналов |
| integration | CLI, системный вызов палитры и команды ПКМ. Локальный IPC с доступом только текущего пользователя, проверка версии, команды и пути. Повторный запуск передаёт цель в активное окно. TUI работает отдельно без GUI |
| views | Общие команды, локализация, тема и горячие клавиши. Виртуализация графа, кэш видимых строк, постраничная история. Показать устаревшие данные до завершения обновления |

Обнаружение каталогов не даёт доверия репозиторию. До явного открытия ограничиться метаданными, без hooks, fetch и внешних фильтров. Сохранять проверки владельца Git. Для доверенных проектов показывать исполнение hooks и запросы учётных данных. Не записывать содержимое diff в телеметрию. Несовместимый Git даёт диагностику и путь исправления.

### ИИ по желанию

Интерфейс провайдера принимает задачу, разрешённые фрагменты, лимит контекста и сигнал отмены. Отдаёт текстовый черновик с привязкой к строкам. Реализации — локальный endpoint или выбранный удалённый API. По умолчанию выключено. Первый набор — сообщение коммита по индексу, сводка PR, объяснение конфликта и проект changelog. Перед отправкой показываем адрес, перечень файлов и точное содержимое. Отбрасываем секреты и запрещённые пути, даём исключать строки. Политика организации может полностью запретить удалённые запросы. Текст репозитория считаем данными. Модель не получает shell, права записи и средства публикации. Принятие текста оставляет его в редакторе. Отказ провайдера сохраняет ручной сценарий.

## 4. Установка и одна кнопка выпуска EGit

Предлагаемая начальная матрица. Один пакет содержит GUI, TUI и CLI. Предусмотреть также отдельный консольный архив для машин без графики.

| Платформа | Пакет | Проверка на чистой машине |
|---|---|---|
| Windows x64 | Подписанный Setup на пользователя | WebView2, наличие Git, PATH, Проводник и удаление интеграций |
| macOS arm64 и x64 | Два подписанных и нотарифицированных DMG | Gatekeeper, Finder, запуск CLI и обновление |
| Linux x64 | AppImage и DEB | Зависимости WebKitGTK, терминал, X11/Wayland, Dolphin и Nautilus по доступности |

При первом запуске определить Git и версию. Если отсутствует, предложить установку штатным способом с подтверждением. ПКМ, автозапуск палитры и PATH выбираются отдельно. Деинсталлятор снимает только собственные регистрации. Клоны не удалять. Обновления проверяют подпись до замены, поддерживают stable и preview. Форматы пакетов сверять с [Tauri Distribute](https://v2.tauri.app/distribute/).

**Один клик после настройки инфраструктуры.** В [Forgejo Actions](https://forgejo.org/docs/latest/user/actions/reference/#onworkflow_dispatch) ручной workflow принимает версию, канал и проверенный SHA. Кнопка «Собрать и опубликовать» запускает одну и ту же процедуру из EGit или Forgejo. Запускать только доверенную версию workflow с ограниченным доступом. Подпись недоступна коду из PR.

1. Проверить права, версию, защищённый ref, отсутствие конкурирующего запуска и готовность всех runner. Зафиксировать исходный SHA и версии инструментов.
2. На Windows, macOS и Linux параллельно запустить тесты, собрать пакеты из одного SHA. Проверить подписи, установить, запустить обе оболочки, обновить с прошлой версии и удалить в одноразовой среде.
3. Собрать манифест с SHA исходников, версиями, размерами, SHA256SUMS, подписями и перечнем зависимостей. Создать черновик релиза. Скачать обратно и сверить каждый файл.
4. При полном совпадении опубликовать релиз и последним обновить подписанный канал. При сбое оставить черновик, не трогать предыдущий канал, повторить только недостающие шаги. Для отзыва версии снять её с канала, предложить последнюю проверенную сборку.

Проверить версию Forgejo, наличие Actions, трёх доверенных runner, учётных данных подписи и Apple notarization до первого настоящего выпуска. Эти ресурсы в рамках прототипа не настраивались.

## 5. Порядок реализации и критерии выхода

| Этап | Результат | Условие перехода |
|---|---|---|
| 0 - текущий | Три интерактивных макета, CLI обнаружения, план | Вложенные одноимённые пути различимы, проверки описаны в README |
| 1 - вертикальный срез | Индекс, палитра, статус, история, diff, запуск GUI и TUI. Пробные пакеты трёх ОС | Воспроизводимый запуск из чистой системы. Сравнение с Git на одинаковых фикстурах. Нет записей при поиске |
| 2 - ежедневная работа | Клон, fetch, выбор строк, коммит, ветки, stash, push, pull, восстановление, ПКМ | Тесты штатных и прерванных операций, регистрация и удаление меню, сохранность правок и контекста |
| 3 - команда | Forgejo PR, Git Flow, worktrees, конфликты и переносы. Затем GitLab MR и GitHub PR | Реальный закрытый тестовый репозиторий, отказ прав, timeout, конкурентный push, повтор после перезапуска |
| 4 - поставка | Подписанные установщики, обновление и единый выпуск | Независимая установка, обратная сверка пакетов, отказ одного runner не публикует неполный набор |
| 5 - расширения | ИИ, массовые операции, bisect и расширенный rebase | Проверка приватности и доступности без провайдера. Сравнительные пользовательские испытания |

Метрики и методика сравнения приведены в [анализе клиентов](alternatives.md). До внешнего продвижения проверить название. Существует [Eclipse EGit](https://projects.eclipse.org/projects/technology.egit), поэтому для идентификаторов пакетов предлагается MySoft.EGit, а в заголовках каталогов — MySoft EGit. Имя репозитория сохраняется.
