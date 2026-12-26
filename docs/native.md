[English](#english) | [Русский](#russian)

<a id="english"></a>

# EGit client guide

The GUI offers 25 themes. Use the top-right theme button or search for “Theme” with Ctrl+K. The built-in console has a theme selector in its top bar. In the native terminal, press T to cycle through 24 themes or F7 to open the full menu. Each interface remembers its own selection.

Extract the three programs into a permanent directory. Windows needs a current Git for Windows and WebView2 for the GUI. Run the TUI in a UTF-8 terminal. On Linux and macOS, omit `.exe`.

~~~powershell
.\egit-gui.exe "D:\Projects" --projects
.\egit-tui.exe "D:\Projects"
.\egit.exe status "D:\Projects\EGit"
~~~

EGit looks for Git in PATH, then in standard locations including SourceTree on Windows. A standard installation needs no configuration. In either window press Ctrl+, to select a trusted git.exe or git executable. In the standalone terminal press F8, enter its full path and press Enter to check the version. Confirm with Enter or press Esc to cancel. F2 clears the field for automatic detection. The CLI provides `egit git-info`, `egit git-check FILE`, `egit git-save FILE` and `egit git-auto`. The choice is shared by all clients for this user. The `EGIT_GIT` environment variable takes priority. EGit passes arguments directly to Git. Commits respect author, signing and hook settings. Open only trusted working trees. Git configuration, filters, hooks and credential helpers can run programs. Directory discovery does not start Git.

## Default interface and context menu

In the EGit window, press Ctrl+, or open “Settings”. In the built-in console, use the settings button or Ctrl+K. In the native TUI press F6 or choose `default-ui` under G. Choose GUI or console and save. This per-user preference applies to future launches. The current window stays open.

Open in EGit, History, Changes and other file or folder actions use this preference. For a one-time override choose “Open once in GUI” or “Open once in EGit console”, or pass `--gui` or `--console` after the path. Both run inside the EGit window. Open in terminal starts the separate `egit-tui` program. Upgrade the installer or register the menu again to see new actions. Remove older Nautilus integration with its original script before upgrading.

In the built-in console, Ctrl+K opens commands and project search. Branches, Git Flow, creation and publication, PR/MR reviews and conflict resolution stay inside the console. Switching interfaces transfers the project, selected pair, file, filter and commit draft. W in the native terminal explicitly opens the GUI.

## Find and open projects

Right-click a folder in Projects to create a subfolder, initialize Git or clone a repository. The folder tree loads one level at a time, including folders without repositories. In the native terminal, focus Projects and press L to browse directories. Choose a URL or select a service, account, organization or group and repository. Load additional pages for larger accounts.

Press Ctrl+K in the GUI, select a parent directory and choose “Find nested”. Search by name, path or branch. Selecting a result opens the working copy without checking out another revision. For a known path, enter the project root and choose Open. Recent paths are available on restart.

SQLite stores the discovery index in the user's MySoft/EGit cache. Set `EGIT_CACHE_DIR` to an absolute directory to override it. The project view shows the last successful local check from status.sqlite3 while Git refreshes the counters in the background. The clock marks cached data. A large discovery root (over 20 repositories) automatically rechecks previously checked paths only. Select a project or use Refresh status to check the rest. No network request is made. Fetch updates the tracking branches. File contents, remote URLs and operation tickets are never stored in status.sqlite3. A new search refreshes the index. Traversal of linked directories and junctions is restricted.

| Native terminal keys | Action |
|---|---|
| 1 to 4, Tab | Select projects, history, files or patch, or move between panels |
| /, H | Search projects or filter history |
| Enter, Z, Esc | Open, maximize or go back |
| T, F7, O | Next theme, theme menu or experience level |
| G, S, P | Git commands, hosting actions or push confirmation |
| F, R, Y | Git Flow, PR/MR or cherry-pick |
| L, V, W | File history, blame or GUI |
| ?, Q | Help or quit |

In the GUI the TUI button switches views in the same window. To start a separate process, open Ctrl+K and choose “Open in system terminal - TUI”.

## From a directory to the first push

1. Choose Create in the GUI and select an existing directory without Git, or clone into a new directory. In the native TUI start with your directory, press I and enter `main` to confirm. Clone is under G.
2. If Git needs an author, enter `Name <name@example.org>` locally. The global profile stays unchanged. Check `.gitignore` and the file list before committing.
3. Stage files with Space in the TUI. Pro mode supports staging and unstaging individual hunks of ordinary text modifications. In the patch panel, use `[` and `]` to select a hunk and U to change its state after confirmation. Refresh a stale patch. Select new, deleted and binary files as a whole.
4. Commit in the GUI or press C in the TUI. The commit includes the entire index, including changes staged outside EGit.
5. If the remote project does not exist, create a private one in the PR/MR and releases section. Enter a name for a personal project, `organization/name` for GitHub or Forgejo, or `numeric_namespace_id/name` for a GitLab group. Verify the server and copy the returned URL.
6. Add `origin` and push the current branch to set its upstream. Git uses SSH keys or its credential helper. Interactive terminal password prompts are disabled. The REST API token is separate. Pull uses `--ff-only`. For diverged histories, choose an explicit merge.

## Predict and resolve conflicts

Run Fetch before checking a pull or merge request. The check compares the locally stored origin branches. A missing branch or an unavailable check is not a clean result. A fork may have a different origin. Check the project and SHAs before continuing. The server can receive new commits after the check.

For local work, compare a source branch with its destination before switching branches. The preview uses Git 2.38 or newer and merge-tree. Git can write temporary objects to its object database. HEAD, branches, the index and working files stay in place. The calculation excludes uncommitted changes, server policies and CI. A clean prediction does not guarantee a successful merge.

To check the current branch against main from the CLI, run this in Bash or PowerShell 7.3 or later.

~~~sh
egit action . merge-preview '{"base":"main","head":"HEAD"}'
~~~

If a merge stops, open a conflicted text file, review each block, keep one side or both, and review the final text before staging. Continue only after all conflicts are resolved. During rebase the current side is the new base. If the file changed externally, reopen it before saving.

## History and releases

Open **About EGit** from the logo or Settings, or press F12 in the standalone terminal. It shows the version, publisher, [Telegram](https://t.me/LNF777) and optional USDT donations on Ethereum (ERC-20).

EGit follows the system language and falls back to English. Choose English, Russian, Simplified Chinese, German, French, Arabic or Spanish under **Settings** (`Ctrl+,`) in either desktop layout, or press F9 on the standalone terminal home screen. The choice is shared. Choose System to follow the OS language again. Git output, server responses and repository data retain their original language. Arabic text shaping in the standalone terminal depends on the terminal emulator.

In a tall desktop window, the graph and diff use the full width. The built-in console places projects and files side by side above them. In the GUI, commit details move below the graph and the file list moves above the editor.

Use **Fetch** to refresh the incoming and outgoing counts without changing working files. **Pull** only fast-forwards. **Push** shows the destination before sending. If both counts are positive, review the divergence first. In the standalone terminal use F2, F3 and F4 on the main screen.

History defaults to one 22 px row per commit in both desktop layouts. The built-in console also uses compact project and file lists. Use Ctrl+, and the list density selector to restore the original spacing. The standalone terminal uses one character row per commit.

History loads in pages of 300 commits. Search and sorting cover the full history. In egit-tui, focus the history panel and press `[` or `]` to cycle through sort orders. EGit caches commit metadata and file names on disk. A change to Git refs invalidates the cached pages. Select A and B on any branches. Comparing trees leaves HEAD and the index unchanged. Enter two full SHAs to go beyond the list. In the TUI use D for manual comparison, A and B for graph rows, X to reverse direction and M to switch merge parents. The first parent is the default. File history follows the current path only. Filtered history uses a simplified graph.

Git Flow uses local `main` and `develop`. After the first commit create `develop` from `main`. Features and releases start on `develop`, hotfixes on `main`. Finish a feature to merge it into `develop`. Finishing a release or hotfix merges it into `main`, creates `v<version>` and merges the source branch into `develop`. Branches remain available.

Steps run sequentially. A conflict can leave earlier steps complete. Inspect history, resolve files in the built-in or an external editor, stage them, then continue or abort the current operation. Push branches and the tag explicitly. Verify the remote tag before publishing a release.

Rebase supports preserving merges, autosquash, continue, skip and abort. During rebase, “ours” refers to the new base. The conflict editor accepts UTF-8 text up to 2 MiB. In the TUI use F2, F3 and F4 for base, ours and theirs. F5 restores the original text. F9 moves to the next block. F6, F7 and F8 keep the current side, the incoming side or both for the active block. Ctrl+Z undoes a selection. F10 saves and stages the result. Resolve modify/delete conflicts, links and binary content with Git.

To inspect another revision without switching the main checkout, create a detached worktree in a new directory. Create a branch there before committing. Blame identifies the last commit for each line at HEAD while ignoring whitespace changes.

For interactive rebase in Pro mode, open Rebase and select “Interactive plan”. Choose a local base branch and review the top-to-bottom order. Use `pick`, `edit`, `squash`, `fixup` or `drop`. Start with `pick` or `edit`. At an edit stop, stage the changes, amend the paused commit and continue. The plan requires a clean working copy and linear history with a common base. Reopen it if the original SHAs change. In `egit-tui` choose `rebase-plan` under G. Use Up and Down to select a commit, Left and Right to change its action, and `[` or `]` to move it.

## Hosting services

Add named profiles in Accounts (S in the native terminal), for example `gitlab:work` and `gitlab:personal`. Each can use a separate HTTPS server or a different login on the same server. Use a short label such as `work` when adding a profile. Connect each profile separately. In a repository, select a profile and bind it to that checkout. A catalog clone saves the binding automatically. EGit checks the origin URL and API server before reusing a binding. When multiple matching profiles are signed in, choose one explicitly. Git transport still uses Git credentials or SSH. Commit name and email are independent repository settings.

### Browser sign-in

1. In either window view press Ctrl+K, find “Accounts” and select the provider. In `egit-tui` press S and choose `login`, then select the service. Use `profile` to inspect settings.
2. Verify the address and permissions. GitHub.com and GitLab.com have built-in public client IDs. For Forgejo use the packaged profile or “Other server”. In the TUI choose `configure`. Enter the HTTPS web base URL including any installation prefix, without `/api`, parameters or credentials, then the public client ID. Save and return to sign-in.
3. Choose “Sign in via browser”. Enter the GitHub one-time code only on GitHub's verification page. For GitLab and Forgejo, confirm access and wait for the local callback. GitHub requests `repo` and GitLab requests `api`. These include access to private projects within your permissions. Forgejo may grant account-wide access.
4. Choose “Check sign-in” or `whoami` to read the server username. A saved local profile alone cannot confirm access to a project.

GitHub Enterprise Server requires a client with Device Flow enabled. For GitLab Self-Managed or Forgejo, register a public client without a secret and specify exactly `http://127.0.0.1:48127/callback`. Port 48127 must be free on the machine running EGit. Private servers need trusted TLS certificates.

### Account commands

Use `_` instead of a project name for account commands. For repository operations supply the owner and project path. These examples show independent actions.

~~~sh
egit hosting github _ profile
egit hosting github _ login
egit hosting github _ whoami
egit hosting github owner/repo reviews
egit hosting github _ logout
egit hosting gitlab _ login
egit hosting forgejo _ configure https://forgejo.example.org YOUR_PUBLIC_CLIENT_ID
egit hosting forgejo _ login
egit hosting forgejo _ whoami
egit hosting forgejo _ logout
egit hosting forgejo _ reset-profile
~~~

GitHub `login` writes the code to stderr and waits in the same process. Without an OS vault a new CLI process cannot reuse the temporary session. Use the GUI, TUI or an environment token.

### Storage and logout

Each provider has one active profile. The server address and public ID are saved in the user's MySoft/EGit directory. Sessions are bound to provider, address and client ID. EGit uses Windows Credential Manager or Linux Secret Service. If the vault is unavailable or unsupported, sessions last only until process exit. With a refresh token EGit attempts to renew the session before expiry.

Choose “Sign out on this device” or run `logout` before switching servers. If deletion fails, check your OS vault. Close other EGit processes as well. To revoke access remotely, use the provider's application settings. Choose “Restore default server” or run `reset-profile` to reset local connection settings.

### Environment variables

Any nonempty provider URL, CLIENT_ID or TOKEN replaces that provider's local profile with environment and build defaults and locks UI editing. Set both address and public ID for a private OAuth server. When using a personal token for a private server, also supply its address. An environment token takes priority over OAuth, blocks browser login and survives `logout`. Remove variables and restart EGit to restore the local profile.

| Provider | Address | Public ID | Personal token |
|---|---|---|---|
| GitHub | EGIT_GITHUB_URL | EGIT_GITHUB_CLIENT_ID | EGIT_GITHUB_TOKEN |
| GitLab | EGIT_GITLAB_URL | EGIT_GITLAB_CLIENT_ID | EGIT_GITLAB_TOKEN |
| Forgejo | EGIT_FORGEJO_URL | EGIT_FORGEJO_CLIENT_ID | EGIT_FORGEJO_TOKEN |

See the [build guide](build.md#forgejo-profile-at-build-time) for `EGIT_DEFAULT_FORGEJO_URL` and `EGIT_DEFAULT_FORGEJO_CLIENT_ID`.

### REST API and Git transport

EGit OAuth and tokens authorize provider REST calls. System Git runs clone, fetch, pull and push using its own SSH keys or credential helper. API login leaves Git transport unchanged. Check `origin` and your access before pushing.

Enter `owner/project` for an existing project. GitLab supports subgroups and uses project-local IIDs. You can list open PRs and MRs, view details, create requests, inspect patches, discuss changes, approve and merge against the expected SHA, check CI and view or create releases. Lists show the first page. If a write fails over the network, check the server before retrying. Permissions and API availability vary by instance. Keep tokens out of repositories and command arguments.

For inline review on all three providers, open a PR or MR and choose “Discussion”, then “By line”. Select a file and an old or new line. Check the project and SHA before posting. In `egit-tui` use `review-context` and `line-comments` under S. Reload the patch after a request changes.

## AI commit suggestions

For an optional Chat Completions-compatible service, set `EGIT_AI_URL` to the full endpoint such as `http://127.0.0.1:1234/v1/chat/completions` and `EGIT_AI_MODEL` to the model name. `EGIT_AI_TOKEN` is optional. External endpoints require HTTPS. Review the entire staged diff for secrets before confirming. EGit does not redact secrets automatically. The limit is 64 KiB. GUI and TUI ask for confirmation. The explicit CLI command `action PATH suggest` sends the patch immediately. The result is text only. No commands are executed.

## File Explorer and CLI

In PowerShell, run this from the extracted Windows build.

~~~powershell
.\context-menu.ps1
~~~

Registration applies to the current user. Windows 11 may show commands in the classic menu. Preview with `-WhatIf` and use `-Remove` before moving the folder. Available actions include changes, history, terminal, blame, comparison with HEAD, staging and unstaging, discovery and initialization. See the [build guide](build.md) for other platforms.

The CLI prints JSON, writes errors to stderr and exits with status 1 on failure. Mutating commands take effect immediately. Diff modes include `pair`, `commit`, `staged`, `worktree` and `untracked`. Git stdout is limited to 16 MiB. Filenames must be UTF-8.

~~~sh
egit scan /work
egit cached /work
egit history /work/app src/main.rs
egit diff /work/app pair "$A" "$B"
egit action /work/app branches
egit hosting github rust-lang/rust list
~~~

<a id="russian"></a>

# EGit - рабочий клиент

В GUI доступны 25 тем. Нажмите кнопку темы справа вверху или найдите «Тема оформления» через Ctrl+K. Во встроенной консоли выберите тему в верхней строке. В отдельном терминале нажимайте T для перебора 24 тем или F7 для открытия полного списка. Каждый интерфейс запоминает свой выбор отдельно.

В архиве три программы. Для Windows нужен актуальный Git for Windows, для окна GUI также WebView2. Распакуйте в постоянный каталог. Запускайте TUI из терминала с UTF-8. В Linux и macOS уберите расширение .exe.

~~~powershell
.\egit-gui.exe "D:\Projects" --projects
.\egit-tui.exe "D:\Projects"
.\egit.exe status "D:\Projects\EGit"
~~~

Git ищется в PATH, затем в стандартных каталогах, включая поставку SourceTree на Windows. При стандартной установке настраивать ничего не нужно. Чтобы выбрать другую версию, нажмите Ctrl+, в окне GUI или встроенной консоли и выберите доверенный файл git.exe или git. В отдельном терминале нажмите F8, укажите полный путь и нажмите Enter для проверки версии. Повторный Enter сохранит выбор, Esc отменит его. F2 очищает поле для автоматического поиска. Команды CLI включают `egit git-info`, `egit git-check ФАЙЛ`, `egit git-save ФАЙЛ` и `egit git-auto`. Все клиенты используют общую настройку текущего пользователя. Приоритет имеет переменная окружения `EGIT_GIT`. Git выполняется напрямую с аргументами. Для commit действуют настройки автора, подписи и hooks. Открывайте только доверенные рабочие копии. Конфигурация Git, фильтры, hooks и credential helpers могут запускать программы. При сканировании каталога Git не запускается.

## Выбор оболочки и контекстное меню

В окне EGit нажмите Ctrl+, или откройте «Настройки». В консольном виде есть шестерёнка и команда в Ctrl+K. В системном терминале нажмите F6 или выберите G -> default-ui. Выберите GUI или консольный вид и сохраните. Настройка общая для пользователя. Текущее окно остаётся открытым, следующий запуск учитывает выбор.

«Открыть в EGit», «История», «Изменения» и остальные команды файла или папки используют этот выбор. Для однократного открытия есть «Разово в GUI» и «Разово в консоли EGit». Флаг после пути — --gui либо --console. Оба режима работают в окне EGit. «Открыть в терминале» запускает отдельный egit-tui. Чтобы появились новые пункты, обновите установщик или заново зарегистрируйте интеграцию. Предыдущую версию меню Nautilus снимайте её исходным скриптом до обновления.

В консольном виде Ctrl+K открывает команды и поиск проектов. Ветки, Git Flow, мастер создания и публикации, просмотр PR/MR и работа с конфликтами остаются внутри консоли. При явном переключении оболочки передаются проект, выбранная пара, файл, фильтр и черновик коммита. В системном терминале W явно открывает GUI.

## Найти и открыть

Нажмите правой кнопкой на папку в проектах, чтобы создать подпапку, инициализировать Git или клонировать репозиторий. Дерево подгружает по одному уровню, включая папки без репозиториев. В нативном терминале выберите панель проектов и нажмите L. Для клонирования укажите ссылку или выберите сервис, аккаунт, организацию или группу и репозиторий. Большие списки загружаются по страницам.

В GUI нажмите Ctrl+K, выберите родительскую папку и «Найти вложенные». Поиск учитывает название, путь и ветку. Выбор результата открывает рабочую копию без checkout. Если известно расположение, укажите корень проекта и нажмите «Открыть». При повторном запуске есть недавние пути. Индекс SQLite хранится в пользовательском кэше MySoft/EGit. Переопределение — абсолютная папка EGIT_CACHE_DIR. При запуске каталог показывает последнюю успешную проверку из status.sqlite3. Часы отмечают сохранённые данные. Git обновляет счётчики в фоне без обращения к серверу. Если в корне больше 20 репозиториев, автоматически перепроверяются уже знакомые пути. Для остальных выберите проект или нажмите «Обновить статус». Команда «Извлечь» обновляет данные с сервера. Содержимое файлов, адреса серверов и подтверждения операций в status.sqlite3 не сохраняются. Новый поиск обновляет индекс. Переход по ссылкам на каталоги и junction ограничен.

В терминале клавиши 1–4 выбирают проекты, историю, файлы и патч. Tab меняет панель, / ищет проект, H фильтрует историю, Enter открывает, Z разворачивает, Esc возвращает, T меняет тему, O переключает сложность, P вызывает подтверждение push, ? показывает подсказки, Q завершает работу. G открывает команды Git, S — действия на сервере. F открывает GitFlow, R — PR/MR, Y — cherry-pick, L — историю файла, V — авторов строк, W — GUI. В GUI кнопка TUI переключает вид в том же окне. Ctrl+K -> «Открыть в системном терминале - TUI» запускает отдельный процесс.

## От папки до отправки

1. В GUI выберите «Создать» и существующую папку без Git или клонируйте в новую папку. Для TUI запустите программу с нужной папкой, нажмите I и подтвердите вводом main. Клонирование доступно через G.
2. Если Git ещё не настроен, задайте локального автора в формате Имя <name@example.org>. Глобальный профиль не меняется. Проверьте .gitignore и список файлов перед первым коммитом.
3. Подготовьте нужные файлы. В TUI используйте пробел. В режиме «Профи» можно переносить отдельные блоки обычных текстовых изменений в индекс и обратно. В панели патча TUI клавиши [ и ] выбирают блок, U меняет его состояние после подтверждения. При устаревшем патче обновите данные. Для новых, удалённых и двоичных файлов используйте выбор целиком.
4. Создайте коммит в GUI или клавишей C в TUI. В коммит войдёт весь подготовленный индекс, в том числе изменения, подготовленные вне EGit.
5. Если проекта на сервере нет, создайте приватный через раздел PR/MR и релизов. Для личного проекта введите имя. Для организации GitHub или Forgejo введите организация/имя, для группы GitLab — числовой namespace_id/имя. Проверьте сервер и скопируйте возвращённый URL.
6. Добавьте origin и отправьте текущую ветку. Push настраивает upstream. Для Git-транспорта используются штатные SSH-ключи и credential helper, интерактивный запрос пароля в терминале отключён. Токен REST API отдельно. Pull работает с --ff-only. При расхождении историй выберите явное слияние.

## Прогноз и разрешение конфликтов

Перед проверкой PR или MR выполните Fetch. Прогноз сравнивает локальные снимки веток origin. Если ветки нет или проверка недоступна, результат неизвестен. У форка может быть другой origin. Сверьте проект и SHA перед продолжением. После проверки на сервере могут появиться новые коммиты.

Для локальной работы выберите исходную и целевую ветки без переключения между ними. Прогноз использует merge-tree из Git 2.38 или новее. Git может записать временные объекты в базу. HEAD, ветки, индекс и рабочие файлы сохраняются. Прогноз не учитывает незакоммиченные правки, ограничения сервера и CI. Даже при отсутствии конфликтов слияние может не пройти.

Проверка текущей ветки перед слиянием в main из Bash или PowerShell 7.3 и новее.

~~~sh
egit action . merge-preview '{"base":"main","head":"HEAD"}'
~~~

Если слияние остановилось, откройте конфликтующий текстовый файл. Пройдите по блокам, оставьте одну сторону или обе и просмотрите результат перед добавлением в индекс. Продолжайте операцию после разрешения всех конфликтов. При rebase текущая сторона соответствует новой базе. При внешнем изменении файла заново откройте его перед сохранением.

## История и выпуск

Нажмите на логотип или откройте «О программе» в настройках. В отдельном терминале нажмите F12. Здесь указаны версия, издатель, [Telegram](https://t.me/LNF777) и реквизиты для добровольной поддержки в USDT через Ethereum (ERC-20).

EGit определяет язык системы. Если он не поддерживается, используется английский. В настройках (`Ctrl+,`) обеих оболочек или по F9 на главном экране отдельного терминала можно выбрать английский, русский, китайский (упрощённый), немецкий, французский, арабский или испанский. Выбор общий. Вернуться к автоматическому определению можно в настройках языка. Вывод Git, ответы серверов и данные репозитория сохраняют исходный язык. Отображение арабской письменности в системной консоли зависит от терминала.

В вертикальном окне граф и сравнение занимают всю ширину рабочей области. Встроенная консоль показывает проекты и файлы рядом над графом. В GUI сведения о коммите переходят под граф, а файлы располагаются над редактором.

**Извлечь** обновляет сведения о ветках и счётчики без изменения рабочих файлов. **Вытянуть** выполняет только прямое обновление ветки. **Отправить** показывает назначение перед отправкой. Если есть и входящие, и исходящие коммиты, сначала изучите расхождение веток. На главном экране отдельного терминала используйте F2, F3 и F4 соответственно.

В GUI и встроенной консоли коммит по умолчанию занимает одну строку высотой 22 пикселя. Во встроенной консоли также уплотнены списки проектов и файлов. Чтобы вернуть исходный вид, нажмите Ctrl+, и измените параметр «Плотность списков». В системном терминале коммит занимает одну текстовую строку.

История загружается по 300 коммитов. Поиск и сортировка охватывают всю историю. В egit-tui перейдите в панель истории и нажимайте `[` или `]`, чтобы менять порядок сортировки. EGit хранит сведения о коммитах и имена файлов в дисковом кеше. При изменении ссылок Git страницы кеша теряют актуальность. Выбрать A и B можно на разных ветках. Прямое сравнение деревьев сохраняет HEAD и индекс. Введите два полных SHA, чтобы сравнить коммиты за пределами списка. В TUI используйте D, A/B для строк графа, X для обратного направления, M для смены родителя merge. По умолчанию выбран первый родитель. История файла ограничена его путём, без отслеживания старого имени. В отфильтрованной истории граф упрощён.

GitFlow использует локальные main и develop. После первого коммита создайте develop от main. Feature и release стартуют от develop, hotfix от main. Завершение feature объединяет её с develop. Для release и hotfix выполняется слияние с main, создаётся тег v<версия>, затем исходная ветка вливается в develop. Ветки сохраняются. Операции выполняются последовательно. При конфликте предыдущие шаги могут уже быть завершены. Проверьте историю, исправьте файлы встроенным или внешним редактором, добавьте их в индекс и выберите продолжение или отмену текущей операции. Ветки и отдельный тег отправляются явно. Сверьте удалённый тег перед публикацией релиза.

Можно запустить rebase с сохранением слияний или autosquash, продолжить, пропустить коммит либо отменить операцию. Во время rebase «наша» сторона относится к новой базе. Редактор конфликтов принимает текст UTF-8 до 2 МиБ. В TUI F2–F4 подставляют базу, нашу или входящую версию, F5 возвращает исходный текст. F9 переходит к следующему фрагменту. F6, F7 и F8 оставляют в выбранном фрагменте нашу сторону, входящую или обе по порядку. Ctrl+Z отменяет выбор. F10 сохраняет результат с добавлением в индекс. При конфликте изменения и удаления, ссылках или бинарных данных разрешите конфликт средствами Git.

Для отдельного просмотра можно создать рабочее дерево с detached HEAD в новой папке. Переключение ветки основного проекта не требуется. Перед коммитом в такой копии создайте ветку. Blame показывает последний коммит для строк файла на HEAD, игнорируя пробельные изменения.

В «Профи» откройте Rebase -> «Интерактивный план». Выберите локальную базовую ветку и проверьте порядок применения сверху вниз. Используйте pick, edit, squash, fixup или drop. Первым оставьте pick либо edit. Для edit подготовьте изменения в индексе, измените остановленный коммит и продолжите операцию. План принимает линейную историю с общей базой и чистую рабочую копию. При изменении исходных SHA откройте план заново. В egit-tui выберите G -> rebase-plan, ↑↓ выбирают коммит, ←→ меняют действие, [ и ] сдвигают строку.

## Серверы

В «Аккаунтах» (S в нативном терминале) создайте профили, например `gitlab:work` и `gitlab:personal`. Укажите короткое имя вроде `work`. Можно указать разные серверы HTTPS или использовать разные логины на одном сервере. Войдите в каждый профиль отдельно. В открытом репозитории выберите аккаунт и привяжите его. При клонировании из каталога привязка сохраняется автоматически. EGit сверяет адрес origin и адрес API перед использованием привязки. Если подходят несколько подключённых профилей, выберите нужный явно. Для передачи данных Git использует свои учётные данные или SSH. Имя и почта автора коммитов задаются отдельно в репозитории.

### Вход через браузер

1. В графическом окне или встроенной консоли нажмите Ctrl+K, найдите «Аккаунты» и выберите провайдера. В отдельном egit-tui нажмите S, выберите login и укажите сервис. Для проверки настроек в TUI есть profile.
2. Проверьте адрес и объём доступа. Для GitHub.com и GitLab.com доступны встроенные публичные Client ID. Для Forgejo используйте профиль поставки или «Другой сервер». В TUI выберите configure. Укажите базовый HTTPS-адрес веб-интерфейса с префиксом установки, без /api, параметров и учётных данных, затем открытый Client ID. Сохраните параметры и вернитесь к входу.
3. Нажмите «Войти через браузер». На GitHub введите одноразовый код с экрана EGit только на странице подтверждения GitHub. В GitLab и Forgejo подтвердите доступ и дождитесь локального возврата в EGit. GitHub запрашивает repo, GitLab — api. Эти разрешения охватывают в том числе закрытые проекты в пределах ваших прав. Forgejo может запросить доступ ко всей учётной записи.
4. Нажмите «Проверить вход» или выберите whoami в TUI. Эта команда читает имя пользователя с сервера. Сохранённый локальный профиль сам по себе не подтверждает доступ к конкретному проекту.

Для GitHub Enterprise Server нужен клиент с включённым Device Flow. Для GitLab Self-Managed и Forgejo зарегистрируйте публичное приложение без секрета с точным адресом возврата `http://127.0.0.1:48127/callback`. Порт 48127 должен быть свободен на машине, где запущен EGit. Для частных серверов нужен доверенный TLS-сертификат.

### CLI

В командах аккаунта вместо имени проекта используется `_`. Для операций конкретного репозитория указывайте путь владельца и проекта. Следующие команды демонстрируют независимые действия.

~~~sh
egit hosting github _ profile
egit hosting github _ login
egit hosting github _ whoami
egit hosting github owner/repo reviews
egit hosting github _ logout
egit hosting gitlab _ login
egit hosting forgejo _ configure https://forgejo.example.org YOUR_PUBLIC_CLIENT_ID
egit hosting forgejo _ login
egit hosting forgejo _ whoami
egit hosting forgejo _ logout
egit hosting forgejo _ reset-profile
~~~

Команда login для GitHub выводит код в stderr и ожидает подтверждения в том же процессе. Если системное хранилище недоступно, отдельный запуск CLI не унаследует временный сеанс. Используйте GUI, TUI или токен окружения.

### Хранение и выход

Для каждого провайдера выбирается один текущий профиль. Адрес и открытый ID сохраняются в пользовательском каталоге MySoft/EGit. OAuth-сеанс привязан к провайдеру, конкретному адресу и Client ID. На Windows EGit использует диспетчер учётных данных, на Linux — Secret Service. Если хранилище недоступно или платформа не поддерживается, сеанс действует до закрытия процесса. При наличии refresh token клиент пытается обновить сеанс перед истечением срока действия.

Перед сменой сервера нажмите «Выйти на устройстве» либо выполните logout. При ошибке удаления проверьте хранилище ОС. Завершите и другие активные процессы EGit. Для отзыва разрешения на стороне провайдера откройте настройки приложений в его веб-интерфейсе. «Вернуть исходный сервер» или reset-profile сбрасывает локальные параметры подключения.

### Переменные окружения

Непустая переменная URL, CLIENT_ID или TOKEN для провайдера заменяет его локальный профиль настройками окружения и поставки и блокирует редактирование через интерфейс. Задайте одновременно адрес и открытый ID для собственного сервера OAuth. Если используете персональный токен для частного сервера, задайте вместе с ним его адрес. Токен окружения имеет приоритет над OAuth, блокирует вход через браузер и сохраняется после logout. Для возврата к локальному профилю уберите переменные и перезапустите клиент.

| Провайдер | Адрес | Публичный ID | Персональный токен |
|---|---|---|---|
| GitHub | EGIT_GITHUB_URL | EGIT_GITHUB_CLIENT_ID | EGIT_GITHUB_TOKEN |
| GitLab | EGIT_GITLAB_URL | EGIT_GITLAB_CLIENT_ID | EGIT_GITLAB_TOKEN |
| Forgejo | EGIT_FORGEJO_URL | EGIT_FORGEJO_CLIENT_ID | EGIT_FORGEJO_TOKEN |

Переменные сборки EGIT_DEFAULT_FORGEJO_URL и EGIT_DEFAULT_FORGEJO_CLIENT_ID описаны в [инструкции](build.md#профиль-forgejo-при-сборке).

### API и транспорт Git

OAuth и токены EGit применяются к REST API провайдера. Операции clone, fetch, pull и push выполняет системный Git с собственными SSH-ключами или credential helper. Вход в API не настраивает Git-транспорт. Перед отправкой проверьте origin и доступ к нему.

Для существующего проекта укажите владелец/проект, для GitLab допустимы подгруппы. Доступны открытые PR/MR, детали, создание, просмотр патча, обсуждение, одобрение и слияние с проверкой ожидаемого SHA, статусы CI, просмотр и создание релизов. Номер для GitLab — IID внутри проекта. Списки содержат первую страницу. При сетевой ошибке записи сначала проверьте результат на сервере. Права и доступность API зависят от инстанса. Для закрытых серверов нужен доверенный TLS-сертификат. Не добавляйте токены в репозиторий и аргументы команд.

Для построчного ревью GitHub, GitLab и Forgejo откройте PR/MR -> «Обсуждение» -> «По строкам». Выберите файл, затем строку старой или новой версии. Проверьте проект и SHA перед отправкой. В egit-tui используйте S -> review-context и line-comments. При обновлении PR перечитайте патч.

## ИИ

Необязательная подсказка к коммиту использует совместимый с Chat Completions сервис. EGIT_AI_URL задаёт полный URL, например http://127.0.0.1:1234/v1/chat/completions, EGIT_AI_MODEL — имя модели, EGIT_AI_TOKEN — необязательный ключ. Для внешних адресов требуется HTTPS. Перед подтверждением проверьте весь staged diff, включая возможные секреты. Автоматического удаления секретов нет. Лимит отправки 64 КиБ. GUI и TUI запрашивают подтверждение. Явная команда CLI action PATH suggest сразу отправляет патч. Результат — текст, без выполнения команд.

## ПКМ и CLI

На Windows в папке распакованной сборки выполните в PowerShell следующую команду.

~~~powershell
.\context-menu.ps1
~~~

Регистрация действует для текущего пользователя. В Windows 11 пункты могут находиться в классическом меню. Для проверки используйте -WhatIf, для удаления перед переносом каталога — -Remove. Доступны изменения, история, терминал, авторы строк файла, сравнение с HEAD, добавление в индекс и исключение из него, поиск вложенных проектов и инициализация папки. Для других платформ см. build.md.

CLI выводит JSON, при ошибке пишет в stderr и завершается с кодом 1. Вызовы с изменением состояния выполняются сразу. Для diff используются режимы pair, commit, staged, worktree и untracked. Лимит стандартного вывода Git 16 МиБ. Имена файлов должны быть в UTF-8.

~~~sh
egit scan /work
egit cached /work
egit history /work/app src/main.rs
egit diff /work/app pair "$A" "$B"
egit action /work/app branches
egit hosting github rust-lang/rust list
~~~
