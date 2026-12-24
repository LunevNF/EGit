# GitHub, Forgejo and GitLab integration

[Русская версия](#русская-версия)

This [shared client plan](plan.md) starts with a local folder and ends with a verified remote branch, merged change and release. The prototype uses mock accounts and resources. The current `crates/core/src/hosting.rs` implements REST via token or OAuth, private and public projects, request listing, creation and details, patches, discussion, approval, expected-SHA merges, checks and releases. See [current limits](native.md) and [acceptance results](acceptance.md). The sections below specify target behavior.

## 1. Independent connection settings

Select server, account, owner and visibility independently. Support personal and subgroup projects on a single GitLab host, personal and organization projects on GitHub, and simultaneous public and self-hosted Forgejo connections.

| Provider | Authentication and API | Creation and compatibility |
|---|---|---|
| GitHub.com and [Enterprise Server](https://docs.github.com/en/enterprise-server@latest/rest/using-the-rest-api/getting-started-with-the-rest-api) | Use `https://api.github.com` or the enterprise base plus `/api/v3`. Prefer [OAuth device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) where enabled, with a least-privilege token option. | [Repository endpoints](https://docs.github.com/en/rest/repos/repos) use `POST /user/repos` or `POST /orgs/{org}/repos`. Pin a supported [API version](https://docs.github.com/en/rest/about-the-rest-api/api-versions) per server in `X-GitHub-Api-Version`. Verify organization policy, SSO and creation rights. |
| Public or self-hosted Forgejo | Preserve URL prefixes before `/api/v1`. Use a public [OAuth PKCE client](https://forgejo.org/docs/latest/user/authentication/oauth2-provider/) or a scoped token. | Check `POST /user/repos` and `POST /orgs/{org}/repos` against the [instance schema](https://forgejo.org/docs/latest/user/api/usage/) at `/swagger.v1.json`. Handle version changes, disabled modules and restricted Swagger. |
| GitLab.com and Self-Managed | [REST v4](https://docs.gitlab.com/api/rest/), including subpath installations. Use [OAuth PKCE](https://docs.gitlab.com/api/oauth2/) or a token. Plan for multiple profiles per host. | [Create projects](https://docs.gitlab.com/api/projects/) through `POST /projects` under a personal namespace or group or subgroup `namespace_id`. Check [version](https://docs.gitlab.com/api/metadata/), tier and group restrictions. Use project IDs and distinguish global IDs from local IIDs. |

Read public projects anonymously when allowed. Require the selected account for writes. Default to private, require explicit public visibility and offer internal visibility only where available. Stop before uploading code if the actual visibility differs.

A connection check should return server address, provider, version, user ID, available namespaces, permissions and timestamp. Distinguish unsupported features, denied access, offline and unverified states. Start with known reads on unfamiliar versions. Test writes only in dedicated projects.

Show three identities before the first push. The local name and email identify the commit author. The API profile manages server resources. SSH or HTTPS may use a different account. Mark unknown transport identities. Keep secrets in the OS vault and use a credential helper or SSH agent for Git. Prevent token forwarding across hosts. Support corporate CAs, proxies and custom SSH ports while retaining TLS and host key verification. Signing out should clear profile caches and credential references while preserving clones.

## 2. Initialize and publish

Start in the catalog, palette or a folder or background context menu. Offer a local-only exit until the first network step. Existing Git repositories start with server setup.

1. **Check the destination.** Show absolute path and owner, verify write access and inspect .git files or directories, bare repositories, parent worktrees and nested roots. Offer the parent or explicitly initialize a nested repository. Explain effects on tracked parent files. Skip nested repositories during staging. Stop on damaged metadata.
2. **Configure locally.** Offer an initial branch under server policy, repository-specific identity, signing with an available key, README, license and ignore templates. Preview edits before [git init](https://git-scm.com/docs/git-init). Keep global configuration unchanged.
3. **Prepare the first commit.** Show included and skipped paths, sizes, binaries and possible secrets. Exclude suspicious files from suggestions and offer LFS for large objects. Review the index diff in the shared editor and edit the message. An empty folder can get a README or remain initialized without commits.
4. **Select the remote.** Create an empty project after checking owner, name, visibility and permissions, or find one by search or exact URL. Inspect refs and divergence. For a remote README offer fetch and comparison, copying files into a separate clone or a new branch after checking the common base. Never force-push automatically or silently merge unrelated histories.
5. **Preview and publish.** Show server, account, namespace, visibility, branches, SHA, file count and size. Validate the clone URL and existing remotes. Request a different name if origin is occupied. [Push with upstream](https://git-scm.com/docs/git-push) for the selected branch only. Offer an allowed branch and PR or MR for protected targets. Explain owner intervention if the first branch cannot be created.
6. **Verify.** Compare remote SHA and upstream. Check visibility, default branch and LFS state. Link to the project and report CI separately.

Record operation ID, path, server, profile, created project ID, confirmed refs and steps. On lost creation responses, look up the full path and verify ownership, visibility and origin. Resolve ambiguity before proceeding. After a push timeout reread the remote SHA. Retry only incomplete steps. Cancellation preserves local Git metadata, commits and server projects.

## 3. Project lifecycle

Use provider type, base URL, account ID and project ID as a compound key. Map worktrees, forks and upstream separately. Poll visible projects and subscriptions only. Respect pagination, quotas and conditional requests. Label stale data. Reconcile timed-out writes before retrying.

| Area | Target behavior |
|---|---|
| Catalog and remotes | Search connections, filter owned, accessible and favorite projects, clone, fork, attach existing folders, rename remotes and separate fetch and push URLs. Show full paths for duplicate names. |
| Issues and inbox | Track assignments, mentions, review requests, labels, milestones, comments, close and reopen. Create branches or worktrees from issues and link requests. Deduplicate notifications by account and server ID. |
| History | Link graph nodes to commits, reviews, CI and immutable line URLs. Compare A and B directly and review from the merge base separately. Fetch missing objects explicitly without checkout. |
| Review | Draft, retarget, assign reviewers, discuss lines, reply, resolve, approve or request changes where supported. Bind notes to path, side, line and diff version. Keep stale comments at their original positions. |
| Merge | Check protections, rights, conflicts, approvals, discussions and CI. Recheck both tips and send expected SHA where supported. Offer permitted merge, squash, rebase or scheduled merge. Retrieve the actual result SHA. |
| CI/CD | Runs, jobs, redacted logs, artifacts, error links, retries, cancellation and parameterized triggers. Attach status to SHA and distinguish missing CI, denied access, queued, running, failed and successful jobs. |
| Releases | Tags, notes, drafts, prereleases where supported, uploads or package links, checksums and verified downloads. Finish Git Flow at the actual SHA. Separate publication from deployment. |
| Permissions | Inspect members, roles, branch and tag rules, visibility and settings. Require privileges and separate confirmation for changes. Link to the relevant server screen for unavailable APIs. |

### Adapter references

- GitHub [Issues](https://docs.github.com/en/rest/issues), [Pull requests](https://docs.github.com/en/rest/pulls/pulls), [Actions](https://docs.github.com/en/rest/actions), [Releases](https://docs.github.com/en/rest/releases).
- GitLab [Issues](https://docs.gitlab.com/api/issues/), [Merge requests](https://docs.gitlab.com/api/merge_requests/), [Discussions](https://docs.gitlab.com/api/discussions/), [Pipelines](https://docs.gitlab.com/api/pipelines/), [Releases](https://docs.gitlab.com/api/releases/).
- Forgejo [instance API and OpenAPI](https://forgejo.org/docs/latest/user/api/usage/) and [Actions](https://forgejo.org/docs/latest/user/actions/reference/). Verify each route and module independently.

## 4. Delivery and acceptance

1. Compare GUI, terminal and CLI on common fixtures for profiles, capabilities, init, API-independent SSH or HTTPS remotes, journaling and recovery.
2. Exercise Forgejo, GitLab and GitHub connection, catalog, clone, creation, first push and verification. Record versions, installation type, tier and available operations.
3. From an issue create a branch, commit and review both a same-project request and a fork. Exercise discussion, CI, merge, tag and release. Repeat with changed HEAD and protected branches.
4. Use sanitized response fixtures and dedicated projects on GitHub.com, Enterprise Server, hosted and private Forgejo, GitLab.com and Self-Managed. Test the oldest and newest supported self-hosted versions. Use only approved synthetic data in public tests.

Include two accounts on one host, duplicate names under different owners, a GitLab subgroup, path prefix, custom SSH port, anonymous public reads, private projects, permission denial, expired token, HTTP 429, partial results, unavailable CI and restart after every network step. Require matching remote SHA, intact drafts, exact unfinished-step reporting, no duplicate resources, no writes to other projects and no secrets in logs. Full coverage remains a release goal.

## Русская версия

# Интеграция EGit с GitHub, Forgejo и GitLab

Это план нативного клиента для [общего ядра GUI, TUI и CLI](plan.md). Сценарий приёмки начинается с папки на диске и заканчивается проверенной серверной веткой, принятым изменением и выпуском. В прототипе нет подключения к аккаунтам или создания реальных ресурсов.

Текущая реализация в crates/core/src/hosting.rs поддерживает REST через токен или OAuth, приватные и публичные проекты, списки и детали PR/MR, создание, патч, обсуждение, одобрение и слияние с ожидаемым SHA, проверки и релизы. [Параметры запуска и ограничения](native.md). Остальные пункты ниже описывают целевой объём и условия приёмки.

## 1. Независимые настройки

Пользователь выбирает сервер, профиль, владельца проекта и видимость отдельно. Например, на одном GitLab Self-Managed можно иметь личный приватный проект и публичный проект подгруппы. GitHub.com допускает работу с личным аккаунтом и с организациями по их правилам. Для Forgejo можно подключить одновременно собственный сервер и публичный хостинг.

| Платформа | Подключение | Создание и контроль совместимости |
|---|---|---|
| GitHub.com, GitHub Enterprise Server | Для облака — `https://api.github.com`, для [Enterprise Server](https://docs.github.com/en/enterprise-server@latest/rest/using-the-rest-api/getting-started-with-the-rest-api) — база сервера с `/api/v3`. [OAuth device flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) при включённой поддержке, альтернативно персональный токен с минимальными разрешениями | [Репозитории](https://docs.github.com/en/rest/repos/repos) — `POST /user/repos` или `POST /orgs/{org}/repos`. Фиксировать поддержанную [версию API](https://docs.github.com/en/rest/about-the-rest-api/api-versions) в `X-GitHub-Api-Version` отдельно для каждого сервера. Проверять доступ организации, SSO и разрешение на создание |
| Forgejo, включая публичные инстансы и собственные установки | URL инстанса с сохранением префикса, API `/api/v1`. При регистрации публичного клиента — [OAuth с PKCE](https://forgejo.org/docs/latest/user/authentication/oauth2-provider/), иначе токен с выбранными областями доступа | Личный владелец или организация. Проверить маршруты `POST /user/repos` и `POST /orgs/{org}/repos` по [схеме конкретного инстанса](https://forgejo.org/docs/latest/user/api/usage/) в `/swagger.v1.json`. Учитывать смену major, выключенные модули и закрытый Swagger |
| GitLab.com, GitLab Self-Managed | [REST v4](https://docs.gitlab.com/api/rest/), включая установки в подкаталоге. [OAuth с PKCE](https://docs.gitlab.com/api/oauth2/) или персональный токен. Поддержать несколько учётных записей одного хоста | [Проекты](https://docs.gitlab.com/api/projects/) — `POST /projects`, выбор личного пространства или `namespace_id` группы либо подгруппы. Учитывать [версию инстанса](https://docs.gitlab.com/api/metadata/), тариф и ограничения группы. В запросах использовать ID проекта, различать глобальные ID и локальные IID |

Для каждой платформы предусмотреть чтение публичных проектов без входа, если сервер его разрешает. Для записи запросить вход в выбранный профиль. По умолчанию предложить приватный проект. Публичный доступ требует явного выбора. Внутреннюю видимость предлагать только при поддержке сервером и владельцем. Если сервер не принял запрошенную видимость, остановиться до отправки кода.

**Проверка подключения** возвращает адрес, тип и версию инстанса, идентификатор пользователя, доступные пространства, разрешения и время проверки. Различать отсутствие возможности на сервере, запрет профилю, недоступность сети и неподтверждённое состояние. Для неизвестной версии начинать с проверенных чтений. Проверять операции записи на выделенном тестовом сервере, исключить пробные записи в проекты пользователя.

**Три разные личности.** Автор коммита — локальные имя и адрес. Профиль API читает и создаёт серверные сущности. Аутентификация Git по SSH или HTTPS может использовать другую учётную запись. Показать все три перед первым push, неизвестного пользователя транспорта обозначить явно. Хранить секреты в системном хранилище, передавать Git доступ через credential helper или SSH agent. Не переносить токен между хостами при редиректе. Поддержать доверенный корпоративный CA, прокси и SSH с отдельным портом. Проверку TLS и ключей SSH сохранять. Выход из профиля очищает его кэш и ссылки на учётные данные, клоны остаются на диске.

## 2. Мастер «Создать Git и опубликовать»

Вход из каталога, палитры или ПКМ по папке и её фону. В любой момент до сетевого шага доступно «Оставить локально». Для существующего Git мастер начинает с подключения сервера.

1. **Определить цель.** Показать абсолютный путь и владельца каталога, проверить возможность записи, `.git` как каталог и файл, bare, внешнюю рабочую копию и вложенные корни. Внутри чужого дерева предложить открыть родительский Git либо явно создать отдельный вложенный. Объяснить последствия для уже отслеживаемых родителем файлов. Не добавлять вложенные репозитории в индекс автоматически. При проблемах с метаданными остановиться до записи.
2. **Настроить локально.** Предложить название начальной ветки с учётом политики сервера, имя и email для этого репозитория, подпись при наличии ключа, README, лицензию и шаблоны игнорирования по стеку. Показать изменения существующих файлов до применения. Запустить [git init](https://git-scm.com/docs/git-init) с выбранной веткой только в подтверждённой папке. Глобальные настройки не менять.
3. **Собрать первый коммит.** Показать включённые и пропущенные пути, размеры, бинарные файлы и возможные секреты. Исключить подозрительные файлы из предложения, предложить LFS для крупных объектов. Отобразить diff индекса в общем редакторе и дать изменить сообщение. При пустой папке предложить README или остановиться на локальной инициализации без коммита.
4. **Выбрать назначение.** Новый проект, существующий проект через поиск либо точный URL. Для нового проекта проверить владельца, имя, видимость и права. Создавать пустой remote без серверных шаблонов. Для существующего прочитать refs и проверить расхождение истории. При наличии серверного README предложить fetch и сравнение, перенос локальных файлов в отдельный клон или публикацию в отдельную ветку после проверки общей базы. Автоматический force push и неявное слияние независимых историй исключить.
5. **Показать план и опубликовать.** Вывести сервер, профиль, пространство, видимость, локальную и удалённую ветки, SHA, размер и число файлов. Кнопка запускает оставшиеся шаги. Получить clone URL через API, проверить адрес и существующие remotes. Если origin занят другой целью, запросить новое имя. Выполнить [push с установкой upstream](https://git-scm.com/docs/git-push) только выбранной ветки. При запрете прямой записи предложить допустимую ветку и PR/MR. Если у пустого проекта нельзя создать первую ветку, указать требуемое действие владельца.
6. **Сверить результат.** Прочитать удалённую ссылку, сравнить SHA, проверить upstream, фактическую видимость, ветку по умолчанию и состояние LFS при использовании. Дать ссылку на проект и отдельно показать CI. Успешный push не означает успешную сборку.

При сбое сохранять в журнале идентификатор операции, путь, сервер, профиль, ID созданного проекта, последние подтверждённые refs и выполненные шаги. После потери ответа на создание запросить сервер по полному пути, сверить владельца, видимость и происхождение, при сомнениях запросить решение. При потере ответа на push сначала перечитать удалённый SHA. Повтор продолжает с незавершённого шага. Отмена не удаляет автоматически локальный Git, коммиты и серверный проект.

## 3. Полный цикл работы с проектом

Общий слой хранит ключ из типа провайдера, базового URL, ID аккаунта и ID проекта. Отдельно хранить соответствие нескольким рабочим копиям, fork и upstream. Опрашивать только видимые проекты и подписки, учитывать постраничную выдачу, ограничения запросов и доступные условные запросы. Помечать устаревшие данные. Не повторять мутации автоматически после тайм-аута.

| Область | Команды и критерий готовности |
|---|---|
| Каталог и remotes | Поиск по всем подключениям, сортировка собственных, доступных и избранных проектов, клонирование, fork, привязка существующей папки, переименование remote, раздельные fetch и push URL. При совпадении имён показывать полный серверный и локальный путь |
| Задачи и входящие | Списки моих задач, упоминаний и запросов на ревью, метки, исполнители, milestone, комментарии, закрытие и повторное открытие. Из задачи создать ветку или worktree, связать PR/MR. Уведомления объединять по серверному ID и аккаунту |
| История и код | Из узла графа открыть коммит на сервере, связанный запрос, CI и ссылку на строки по неизменяемому SHA. Для двух коммитов сравнивать конечные деревья A -> B. Для ревью отдельно показывать изменения с общей базы. Недостающие объекты запрашивать выбранным fetch без checkout |
| PR/MR и ревью | Черновик, смена цели, запрос рецензента, построчные обсуждения, ответы, разрешение тем, одобрение и запрос изменений по возможностям сервера. Привязка комментария включает путь, сторону, строку и версию diff. Устаревший комментарий не переносить на новую строку автоматически |
| Слияние | Проверять защиту ветки, права, конфликты, требуемые одобрения, обсуждения и CI для актуального SHA. Поддержать разрешённые merge, squash, rebase и отложенное слияние. Перед записью сверить обе вершины. Передавать ожидаемый SHA в API при поддержке. После слияния получить фактический SHA |
| CI/CD | Запуски, задания, логи с маскированием секретов, артефакты, переход к ошибке, повтор, отмена и ручной запуск с параметрами. Привязывать результат к SHA. Различать отсутствие CI, отсутствие доступа, очередь, выполнение, сбой и успех |
| Релизы | Теги, заметки, черновик или локальная подготовка, prerelease при поддержке, загрузка файлов либо ссылки на пакеты, контрольные суммы и сверка скачивания. Завершение Git Flow по фактическому SHA. Действия публикации и развёртывания показывать раздельно |
| Права и параметры | Чтение участников, ролей, правил веток и тегов, видимости и настроек проекта. Изменения выполнять только с соответствующими правами и отдельным подтверждением. При отсутствии API открывать точный экран сервера с объяснением ограничения |

### Справочники для реализации адаптеров

- GitHub — [Issues](https://docs.github.com/en/rest/issues), [Pull requests](https://docs.github.com/en/rest/pulls/pulls), [Actions](https://docs.github.com/en/rest/actions), [Releases](https://docs.github.com/en/rest/releases).
- GitLab — [Issues](https://docs.gitlab.com/api/issues/), [Merge requests](https://docs.gitlab.com/api/merge_requests/), [Discussions](https://docs.gitlab.com/api/discussions/), [Pipelines](https://docs.gitlab.com/api/pipelines/), [Releases](https://docs.gitlab.com/api/releases/).
- Forgejo — [API и OpenAPI инстанса](https://forgejo.org/docs/latest/user/api/usage/), [Forgejo Actions](https://forgejo.org/docs/latest/user/actions/reference/). Проверять каждый маршрут и доступность модуля отдельно. Сходство названий с GitHub не гарантирует совпадения контрактов.

## 4. Очерёдность реализации и приёмка

1. **Основа.** Общая модель профилей и возможностей, локальный init, обычные SSH/HTTPS remotes без API, журнал и восстановление. Сравнить результаты GUI, TUI и CLI на одних фикстурах.
2. **Все три адаптера.** В порядке Forgejo -> GitLab -> GitHub реализовать подключение, каталог, clone, создание, первый push и проверку. Для каждого этапа зафиксировать проверенные версии, тип установки, тариф и доступные операции.
3. **Командная работа.** Для каждой платформы пройти задачу -> ветку -> коммиты -> PR/MR из того же проекта и из fork -> обсуждение -> CI -> слияние -> тег -> релиз. Повторить с изменившимся HEAD и запретом прямой записи.
4. **Регрессия перед выпуском.** Контрактные тесты на обезличенных ответах, затем сквозные на выделенных проектах GitHub.com, Enterprise Server, публичного и собственного Forgejo, GitLab.com и Self-Managed. Для собственных серверов проверить старшую и младшую заявленные версии. Публичные испытания проводить только на специально разрешённых синтетических данных.

В матрице обязательны два аккаунта одного хоста, одинаковые имена разных владельцев, подгруппа GitLab, сервер в подкаталоге, нестандартный SSH-порт, публичное чтение без авторизации, приватный проект, отказ по правам, истечение токена, 429, частичная выдача, недоступный CI и перезапуск после каждого сетевого шага. Критерии — отсутствие записей в соседних проектах, повторных сущностей и секретов в журналах, совпадение удалённого SHA, сохранение черновиков и точное указание незавершённого шага. До прохождения этих испытаний интеграция остаётся запланированной.
