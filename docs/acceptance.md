# Preview acceptance report

## Live server tests

The shared Rust core used a temporary OAuth application and a separate private project on each personal account. Forgejo and GitLab used PKCE. GitHub used Device Flow.

| Provider | Verified operations |
|---|---|
| Forgejo | Created project, pushed primary and working branches, created tag, release v0.0.1-test and PR #1, read 250-byte patch |
| GitLab.com | Created project, wrote to two branches through the API, created release and MR !1, read 235-byte patch |
| GitHub.com | Created private project and two branches via API, created release v0.0.1-test and PR #1, read 204-byte patch, posted and verified a README.md line comment |

Temporary grants, client registrations and test projects were removed. Forgejo confirmed deletion. GitLab returned 404 for the project URL. GitHub confirmed access revocation and project deletion. Registration lists were rechecked. When repeating the test use disposable projects only, remove your temporary clients and projects, and verify revocation.

A separate read-only test on [rust-lang/rust PR 168145](https://github.com/rust-lang/rust/pull/168145) covered the PR list, revision, patch, line comments and CI. Shell switching, inline review and commit reordering in Chrome used a local fixture without remote writes. Corporate GitLab writes and approvals or merges by a second participant remain untested. See the [client configuration guide](native.md).

## Interfaces and packaging

Chrome tests used captured core responses for history, A/B selection and a round trip to the terminal view with file selection retained. Tauri writes were outside the [visual checks](parity.md).

Windows and Linux x64 builds were produced. Debian container tests covered package installation, CLI execution, TUI help and removal. A [Windows Server 2022 runner](https://github.com/LunevNF/EGit/actions/runs/51560825451) installed, reinstalled and removed the unsigned package, checked the registered version and shortcuts, ran CLI status and TUI help and verified the test file after removal. Desktop integration on Windows 10 and 11 needs separate interactive checks. macOS and signing are deferred.

## Permanent registrations

On Windows the CLI generated sign-in URLs for GitHub Device Flow and for GitLab.com and private Forgejo with PKCE. The URLs were opened manually in Chrome. For each provider two new CLI processes returned the same `whoami` result without another consent prompt. After `logout`, the profile returned `connected=false`. Browser checks confirmed each grant was revoked and each permanent registration retained. These tests made no project writes.

Local Chrome checks covered the palette, three profiles, private server form and Esc. The fixture used CLI profile responses. Browser launch from packaged Tauri, Linux Secret Service and long-running refresh require separate testing.

# Приёмка предварительной версии

## Серверы

Тест проводился через общее Rust-ядро в личных пространствах. Для каждого сервера использовались временное приложение OAuth и отдельный приватный проект. Для Forgejo и GitLab использовался PKCE, для GitHub — Device Flow.

| Сервер | Проверено записью и чтением |
|---|---|
| Forgejo | Создание проекта, push основной и рабочей ветки, тег, релиз v0.0.1-test, PR #1 и чтение патча (250 байт) |
| GitLab.com | Создание проекта, две ветки с изменениями через API, релиз, MR !1 и чтение патча (235 байт) |
| GitHub.com | Создание приватного проекта, две ветки через API, релиз v0.0.1-test, PR #1, чтение патча (204 байта), отправка комментария к строке README.md и проверка его через API |

После проверки на всех трёх серверах отозваны разрешения, удалены регистрации OAuth и тестовые проекты. Forgejo подтвердил удаление, адрес проекта GitLab.com вернул 404. GitHub подтвердил отзыв доступа и удаление проекта. Список регистраций OAuth проверен повторно. При повторной проверке обязательно удалить свои тестовые проекты и регистрации и проверить отзыв доступа. Не используйте рабочие проекты.

GitHub.com проверен отдельно в режиме чтения на [публичном PR](https://github.com/rust-lang/rust/pull/168145). Ядро получило список PR, версию, патч, комментарии к строкам и CI. Смена оболочки, построчное ревью и перестановка коммитов в Chrome проверены на локальном тестовом наборе без серверных изменений.

Запись на корпоративной установке GitLab, одобрение и слияние от лица второго участника в эту проверку не входили. Настройка собственных идентификаторов приложений описана в [руководстве](native.md).

## Интерфейсы и поставка

В Chrome на снимке ответов ядра проверены история, выбор A/B и переход из сравнения в терминальный вид и обратно с сохранением выбранного файла. Это проверка фронтенда без записи через Tauri. [Сравнение с прототипом](parity.md) фиксирует границы проверки.

Собраны Windows x64 и Linux x64. В контейнере Debian проверены установка и удаление пакета, запуск CLI и справки TUI. На [чистой Windows Server 2022](https://github.com/LunevNF/EGit/actions/runs/51560825451) прошли установка, повторная установка и удаление неподписанного пакета. Проверены версия в реестре, ярлыки, CLI status, справка TUI и сохранность тестового файла после удаления. Интеграцию с рабочим столом Windows 10 и 11 требуется проверить отдельно. macOS и подпись отложены.

## Постоянные регистрации EGit

На Windows проверены GitHub Device Flow, GitLab.com и частный Forgejo с PKCE. Использованы постоянные публичные клиенты. URL входа от CLI открывался вручную в Chrome. Для каждого сервиса два новых процесса CLI получили одно и то же имя через whoami без повторного согласия. Затем выполнен logout, профиль показал connected=false. В браузере подтверждён отзыв доступа на каждом сервере и наличие самой регистрации. В этой проверке запросов записи к проектам не было.

В Chrome проверены палитра, переключение трёх профилей, форма частного сервера и возврат по Esc. Для показа использованы ответы profile от CLI через локальный стенд. Этот тест не покрывает запуск браузера из упакованного Tauri, получение токена в Linux Secret Service или длительное обновление токенов.
