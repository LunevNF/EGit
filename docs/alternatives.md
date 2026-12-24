# Where EGit should save time

[Русская версия](#русская-версия)

A developer with many projects may remember only part of a path or branch. The goal is to find the right worktree across configured roots, inspect its state, open a specific change and return to the original task. A clear graph is useful only after identifying the correct clone.

This comparison draws on vendor and project documentation. It samples different approaches. Download rankings and hands-on timing are outside the study. An omitted feature implies nothing about availability in another client. The design and risk columns describe proposals for EGit.

## Ideas to adopt

| Source | Documented behavior | EGit design | Risk to address |
|---|---|---|---|
| [GitKraken Desktop Workspaces](https://help.gitkraken.com/gitkraken-desktop/workspaces/) | Folder-based groups, batch fetch and pull, PRs in Launchpad | Search paths, names, branches and remotes across groups. Open the worktree from a review queue. | Preview targets, show per-target results and retry failures only. |
| [Sourcetree](https://www.sourcetreeapp.com/) | Graph, clickable commit details, Git Flow, stash and cherry-pick | Inspect changes or start a transfer from a graph node. | Keep HEAD unchanged during inspection. Show both branches and the path at confirmation. |
| [Fork](https://www.git-fork.com/) | Line staging, interactive rebase, historical file trees and stashes in history | Open an old file, compare with the current file and return to the same node. | Distinguish editable and historical versions. Explain invalidated selections after external edits. |
| [Tower](https://www.git-tower.com/features/undo/) | Undo local commits, stashes and discarded edits | Show concrete recovery actions and affected files in an operation log. | Require restore data. Offer revert for published changes. |
| [GitHub Desktop](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request) | Preview target, diff and automatic merge feasibility before PR creation | Use one PR and MR review screen. Refresh comparisons while keeping the description when retargeting. | Show conflicts, CI and merge permissions independently. Mark server state unknown offline. |
| [lazygit](https://github.com/jesseduffield/lazygit/blob/master/docs/keybindings/Keybindings_en.md) | Context-sensitive pane actions and focused navigation into diffs | Identify the active pane by border and title and show its commands in the footer. | Suppress shortcut letters during filtering. Restore previous focus on Esc. |
| [Magit](https://docs.magit.vc/magit/Introduction.html) | One staging command for files, hunks and lines. Support for interrupted operations. | State the scope before acting, such as Stage 4 lines. Detect interrupted transfers on open. | If selected lines disappear, never fall back to staging the whole file. |
| [TortoiseGit](https://tortoisegit.org/docs/tortoisegit/tgit-dug-blame.html) | Blame follows renames, can ignore whitespace and links to revisions. | From a file menu inspect authorship, commit and prior version. Keep line and filters on return. | Indicate ignored whitespace and explain why new files lack history. |
| [GitLab](https://docs.gitlab.com/user/project/merge_requests/cherry_pick_changes/) | Transfer a commit or MR result and prepare another MR. | Offer a dedicated target-based backport branch and draft MR. | Avoid duplicate requests. Identify a single commit versus the merge result. |
| [GitKraken CLI AI](https://help.gitkraken.com/cli/GK-CLI-ai-features/) | Provider choice, commit and PR drafts, suggested change splits | Share an opt-in command across clients. Preview the provider and exact data and allow exclusions. | Limit transmitted context. Keep output editable and prevent command execution. |

## Three potential advantages

### 1. Find the right repository

A tree works for a known path. Eight levels of folders and repeated names make side-by-side comparison harder. Start with flat search results that expose distinguishing path segments. Use the tree to narrow scope. Preserve the query, worktree and list position in each client. Navigation history also stores commit, file and line.

Test a repository containing an independent nested repository, a submodule and two worktrees sharing history. Continue below discovered roots while skipping internal metadata. Git permits a [.git file](https://git-scm.com/docs/gitrepository-layout/) in submodules and linked worktrees. Group related history while retaining each branch, index and pending change. Show the last check for offline drives. Suggest checking roots and exclusions on empty results.

### 2. Release under branch protection

[Classic Git Flow in GitKraken](https://help.gitkraken.com/gitkraken-desktop/git-flow/) finishes a feature into develop and a release or hotfix into main and develop with a tag. Reviews can separate these steps by days. Track actual SHAs and request links.

For `release/2.4.0` under mandatory review, follow these steps.

1. Check develop freshness and version uniqueness. Show the exact base commit.
2. Create the release branch. Confirm push and the request to main separately.
3. Fetch the server result after merge. Use the final main SHA for squash. Leave the step pending until verified.
4. Offer a tag at the confirmed SHA and a back-merge to develop under project policy. Stop if that tag already points elsewhere. Track artifacts separately.
5. If the second request fails, restart there. Retain the release branch until both directions are verified.

Easy shows the next available step, consequences and blockers. Pro adds exact commands, SHAs, strategy and manual branch selection. Switching modes retains the plan and draft.

### 3. Transfer a fix and return

Preview commit order, source SHAs, target worktree and branch. Offer a separate worktree for an active checkout. For a merge, select the mainline and show the diff against it. At a conflict show current and remaining steps. [Git cherry-pick](https://git-scm.com/docs/git-cherry-pick) supports continue, skip, abort and quit while retaining the current state. Ask before skipping an empty result. After completion compare with the target, offer a request and restore the previous graph selection on return.

## How to measure improvement

These are acceptance targets. Measure background indexing, server latency and user actions separately. Prototypes test navigation and readability. Measure Git performance with native clients.

| Scenario | Target |
|---|---|
| Warm local SSD index, 1,000 worktrees, 20 repeated names, 200 prepared queries | At most 100 ms p95 from query change to rendered results, offline. Record cold scan time and omissions separately. |
| Find a known branch, open a file and return | Open search, type and confirm. One Back restores the list and selection. Zero writes to neighboring projects. |
| Right-click a file in a nested project | Reach nearest worktree history through one submenu. Show alternatives if ambiguous. |
| Stage 4 of 12 changed lines and switch modes | Exact staged contents with draft and position retained. |
| Transfer three commits, conflict on the second and abort | Preserve initial edits. Repeat with conflict resolution and apply each commit exactly once. |
| Interrupt a release after merge, time out request creation and restart | One correct tag, no duplicate PR and clear unfinished steps. |
| Keyboard-only at 1366 by 768 and terminal 100 by 30 in both monochrome themes | Current target and focus visible, changes distinguished by text and signs, no keyboard traps. |

Use identical repository snapshots, permissions and onboarding time. Counterbalance task order for novices and experienced developers. Each participant uses EGit and two platform-appropriate alternatives. Record unassisted success, median time, action count, wrong destinations and recovery results. Report unsupported scenarios separately. The search-and-return target is at least 25 percent faster than the best measured alternative with equal or higher success and no data loss. The advantage remains a hypothesis until tested.

## Русская версия

# Какие задачи EGit должен решать быстрее

Частый сценарий для разработчика с десятками проектов — «помню часть пути или ветки -> нахожу нужную рабочую копию -> вижу её состояние -> открываю конкретное изменение -> возвращаюсь к прежней задаче». Поэтому первый приоритет — поиск по всем выбранным корням и точное переключение между рабочими копиями. Лучший граф коммитов мало поможет, если в нём открыт одноимённый соседний проект.

Ниже — анализ возможностей по документации производителей и проектов. Это выборка разных подходов, без рейтинга по загрузкам и без замеров на установленных клиентах. В последних двух столбцах приведены проектные решения и риски EGit. Отсутствие функции в таблице ничего не говорит о её наличии у конкурента.

## Что перенять

| Источник | Наблюдаемое поведение | Решение для EGit | Какую ошибку предупредить |
|---|---|---|---|
| [GitKraken Desktop, Workspaces](https://help.gitkraken.com/gitkraken-desktop/workspaces/) | Привязка локальной группы к каталогу, групповые fetch и pull, просмотр PR в Launchpad | Поиск по пути, имени, ветке и remote во всех группах. Из списка «ждут моего ревью» переход прямо к рабочей копии | Перед групповой операцией показывать список целей. Выводить итог по каждой, повторять только неудачные |
| [Sourcetree](https://www.sourcetreeapp.com/) | Граф, сведения о коммите по клику, Git-flow, stash и перенос коммитов | Выделение узла открывает состав изменений. Начать перенос можно в той же точке | Выбор для просмотра не меняет HEAD. Рядом с подтверждением видны обе ветки и путь |
| [Fork](https://www.git-fork.com/) | Подготовка отдельных строк, интерактивный rebase, дерево файлов на момент коммита, stash в истории | Из строки истории открыть версию файла, сравнить с рабочей и вернуться к тому же узлу | Отделять историческую версию от редактируемой. При изменении файла извне сбросить устаревшее выделение с пояснением |
| [Tower](https://www.git-tower.com/features/undo/) | Отмена локального коммита, операций с отложенными и отброшенными правками | Журнал с конкретным действием восстановления и перечнем затронутых файлов | Отмена возможна лишь при наличии данных для восстановления. Для опубликованного изменения предлагать обратный коммит |
| [GitHub Desktop](https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/creating-a-pull-request) | Перед созданием PR видны целевая ветка, diff и возможность автоматического слияния | Один экран проверки для PR и MR. Смена цели обновляет сравнение, сохраняя введённое описание | Различать отсутствие конфликтов, прохождение CI и право слияния. При отсутствии сети статус неизвестен |
| [lazygit](https://github.com/jesseduffield/lazygit/blob/master/docs/keybindings/Keybindings_en.md) | Контекстные команды панелей, переход к файлу внутри diff с сохранением фокуса | В консоли выделить активную панель рамкой и заголовком. Внизу показывать команды именно этой панели | Не запускать команды буквами при вводе фильтра. Возвращать фокус по Esc в предыдущую панель |
| [Magit](https://docs.magit.vc/magit/Introduction.html) | Одна команда подготовки действует на файл, блок или выделенные строки. Интерфейс сопровождает прерванные операции | Показывать масштаб действия до нажатия, например «Подготовить 4 строки». При открытии репозитория распознавать незавершённый перенос | Если выбранные строки перестали существовать, запретить автоматический переход к действию над целым файлом |
| [TortoiseGit](https://tortoisegit.org/docs/tortoisegit/tgit-dug-blame.html) | В просмотре авторства можно отслеживать переименования, игнорировать пробелы, переходить к ревизиям | ПКМ по файлу -> авторство -> коммит -> предыдущая версия. Путь назад сохраняет строку и фильтры | Отмечать активное игнорирование пробелов. Для нового файла объяснить отсутствие истории |
| [GitLab](https://docs.gitlab.com/user/project/merge_requests/cherry_pick_changes/) | Перенос отдельного коммита или изменений MR с возможностью подготовить следующий MR | Для исправления в поддерживаемой версии предложить отдельную ветку от целевой и черновик MR | Не дублировать исходный MR. Указывать, переносится один коммит или результат слияния |
| [GitKraken CLI, AI](https://help.gitkraken.com/cli/GK-CLI-ai-features/) | Выбор провайдера, черновики коммита и PR, варианты разделения изменений | Общая команда двух оболочек, по умолчанию отключена. Перед отправкой показывать провайдера и точный состав данных, разрешать исключить файлы | Не передавать весь проект по умолчанию. Ответ остаётся редактируемым предложением, без исполнения команд |

## Где EGit может выиграть

### 1. Как найти нужный репозиторий

Дерево каталогов удобно, когда путь известен. В дереве глубиной восемь уровней раскрытие каждого родителя требует помнить путь, а одинаковые имена сложно сопоставить. Плоская выдача с различающей частью пути позволяет сравнить строки сразу. Поэтому основной вход — поиск, дерево доступно для уточнения области. В обеих оболочках сохраняются запрос, выбранная рабочая копия и положение списка. История переходов отдельно хранит выбранный коммит, файл и строку.

Проверочный пример — в одной папке лежат самостоятельный репозиторий, вложенный репозиторий, подмодуль и две рабочие копии одной истории. Сканирование продолжается ниже найденного корня, пропуская служебный каталог. [Git допускает файл .git](https://git-scm.com/docs/gitrepository-layout/) у подмодулей и связанных рабочих копий. Группировка по общей истории не должна скрывать различия в ветках, индексе и незаписанных изменениях. Недоступный диск получает отметку времени последней проверки. Пустой результат поиска предлагает проверить корни и исключения.

### 2. Как выпустить версию без случайной публикации

[Классический Git-flow в GitKraken](https://help.gitkraken.com/gitkraken-desktop/git-flow/) завершает feature в develop, а release и hotfix — в main и develop с тегом. В проекте с защищёнными ветками между этими шагами может пройти несколько дней. EGit должен сохранять прогресс по фактическим SHA и ссылкам на запросы слияния.

Пример для release/2.4.0 при политике обязательного ревью

1. Выбрать исходный develop, проверить его актуальность и уникальность версии, показать точный исходный коммит.
2. Создать ветку релиза. Отдельно подтвердить отправку и открытие PR или MR в main.
3. После слияния заново получить результат с сервера. Для squash использовать SHA итогового коммита в main. При отсутствии подтверждения оставить шаг ожидающим.
4. Предложить тег на проверенном SHA и возврат релизных исправлений в develop по правилам проекта. Существующий тег на другом SHA останавливает шаг. Выпуск артефактов отслеживается отдельно.
5. Если второй PR не создался, возобновить с этого шага. Сохранить релизную ветку до проверки обоих направлений.

Лёгкий режим показывает следующий доступный шаг, его последствия и причину блокировки. Профи раскрывает SHA, точные команды, варианты стратегии и ручной выбор веток. Смена режима не пересоздаёт план и не сбрасывает черновик.

### 3. Как перенести исправление и вернуться к задаче

Для нескольких коммитов показать порядок, исходные SHA, целевую рабочую копию и её ветку. Если пользователь занят в другой ветке, предложить отдельную рабочую копию. Для merge-коммита явно выбрать основного родителя и показать diff относительно него. При конфликте показать текущий шаг и оставшуюся очередь. [Git cherry-pick](https://git-scm.com/docs/git-cherry-pick) различает продолжение, пропуск, отмену последовательности и выход с сохранением текущего состояния. Пропускать пустой результат без решения пользователя нельзя. После завершения открыть сравнение с целевой веткой и предложить PR или MR. Возврат ведёт к прежнему выделению в графе.

## Как проверять преимущество

Это критерии приёмки будущей реализации. Время фонового индексирования, ответа сервера и действий человека измеряется отдельно. Прототип позволяет проверить путь и читаемость, но не производительность Git.

| Испытание | Цель |
|---|---|
| Локальный SSD, прогретый индекс, 1 000 рабочих копий, 20 повторяющихся имён, 200 заранее подготовленных запросов | p95 от изменения запроса до отрисовки выдачи ≤ 100 мс. Поиск без сети. Отдельно фиксировать длительность первого обхода и пропуски |
| Найти известную ветку, открыть файл, вернуться | Вызов поиска, ввод, подтверждение для открытия рабочей копии. Один переход назад из деталей восстанавливает список и выделение. Ноль действий записи в соседнем проекте |
| ПКМ по файлу вложенного проекта | Одно подменю до истории. Открыта история ближайшей рабочей копии. При неоднозначности пользователь видит варианты |
| Подготовить 4 из 12 изменённых строк, сменить режим | В индексе ровно выбранные изменения. Черновик и позиция сохранены |
| Перенести 3 коммита, на втором вызвать конфликт, затем отменить | Нет потерь исходных локальных правок. При повторном прохождении с разрешением конфликта каждый коммит применён один раз |
| Прервать выпуск после слияния, имитировать тайм-аут ответа на создание PR и повторный запуск | Один тег на нужном SHA, без повторного PR. Отдельно видны незавершённые шаги |
| Повторить основные пути на 1366×768 и в терминале 100×30, только клавиатурой, в обеих монохромных темах | Всегда видны текущая цель и фокус. Изменения различаются по знакам и тексту. Нет ловушек фокуса |

Для сравнения взять одинаковые снимки репозиториев и учётные права, одинаковое время знакомства с интерфейсом. Начинающие и опытные разработчики проходят сценарии в разном порядке, каждый в EGit и в двух подходящих по платформе клиентах. Записывать успешность без помощи, медиану времени, число действий, ошибки выбора цели и результат восстановления. Недоступный в клиенте сценарий отмечать отдельно. Цель для поиска и возврата — минимум на 25% быстрее лучшего из проверенных аналогов при той же или большей успешности и без потери данных. До такого испытания преимущество остаётся гипотезой.
