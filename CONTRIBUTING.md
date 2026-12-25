[English](#english) | [Русский](#russian)

<a id="english"></a>

# Contributing to EGit

1. Fork [LunevNF/EGit](https://github.com/LunevNF/EGit) and branch from the latest `dev`.
2. Keep the change focused and add a regression test. You can write commit messages and pull requests in either English or Russian.
3. Open a pull request targeting `dev` in the official repository. Include the user scenario, limitations, platforms and checks performed. The owner, @LunevNF, reviews changes and decides whether to merge. Updates to a PR require another review.

Keep the original LunevNF credits, contacts and donation controls intact in forks and internal builds. Credit your own changes separately. See section 4.1.

The [EGit license](LICENSE) covers contributions, including permission to distribute official builds. Submit only material you are entitled to contribute. Keep compiled binaries out of forks. The `main` branch is reserved for reviewed changes. The [GitHub workflow](.github/workflows/release.yml) checks pull requests to `dev` and `main`. Only a verified merge into the official `main` can trigger publication of unsigned Windows and Linux releases after successful checks.

## Implementation

Keep Git operations, path validation and repository state in `crates/core`. Exercise command changes in the CLI, Tauri GUI, built-in console and standalone Ratatui client. Preserve approved prototypes when updating tests. For interface changes check the entry point, keyboard navigation, return path, empty and error states, focus and selection. Follow the [desktop design system](docs/design-system.md).

## Local checks

Install Rust with rustfmt and Clippy, Git, Node.js, Python 3 and Tauri system dependencies. See [building](docs/build.md) and [Linux](docs/linux.md).

~~~sh
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets --all-features -- -D warnings
cargo test --locked --workspace
node tools/test_native_ui.js
node tools/test_terminal_ui.js
node tools/test_review.js
node tools/test_accounts.js
node tools/test_revisions.js
node tools/test_copy.cjs
python -m unittest tools.test_discover tools.test_release
~~~

Use a temporary working copy and Google Chrome for visual checks. Node tests cover code and command contracts. Test the packaged WebView and installer separately.

Remote write tests require explicit permission and an isolated private project. Remove test resources, revoke temporary access and verify cleanup. Keep raw logs and environment configuration out of reports. See [SECURITY.md](SECURITY.md) for private reporting.

<a id="russian"></a>

# Работа над EGit

1. Создайте форк [LunevNF/EGit](https://github.com/LunevNF/EGit) и отдельную ветку от актуальной `dev`.
2. Добавьте тест на изменённый сценарий. Сообщения коммитов и описания PR можно писать на английском или русском языке.
3. Отправьте PR в ветку `dev` официального репозитория. Опишите сценарий, ограничения, платформы и проведённые проверки.

Сохраняйте данные LunevNF, контакты, реквизиты и функции донатов в форках и внутренних сборках согласно пункту 4.1. Свои изменения подписывайте отдельно.

Вклады принимаются по [лицензии EGit](LICENSE), включая разрешение на выпуск официальных сборок. Отправляйте только те материалы, на которые у вас есть права. Не размещайте сборки в форках. Владелец проекта @LunevNF рассматривает предложения, может запросить доработки и принимает решение о слиянии. После новых изменений требуется повторная проверка.

## Изменения

Ветка `main` содержит проверенные изменения. [GitHub Actions](.github/workflows/release.yml) проверяет PR в `dev` и `main`. Публикация неподписанных сборок для Windows и Linux предусмотрена только после подтверждённого слияния PR в `main` официального репозитория и успешных проверок.

Логику операций, проверку путей и состояние Git размещайте в crates/core. Изменения публичных команд проверяйте в CLI, графической оболочке Tauri, встроенной консоли и отдельном Ratatui. Не меняйте согласованные эталоны в prototype для прохождения тестов. При изменении интерфейса сверяйте точку входа, действия с клавиатуры, возврат, пустые состояния, ошибки и сохранение контекста. Учитывайте [дизайн-систему](docs/design-system.md).

## Локальная проверка

Нужны Rust с rustfmt и Clippy, Git, Node.js, Python 3 и системные зависимости Tauri. См. [сборку](docs/build.md) и [Linux](docs/linux.md).

~~~sh
cargo fmt --all --check
cargo clippy --locked --workspace --all-targets --all-features -- -D warnings
cargo test --locked --workspace
node tools/test_native_ui.js
node tools/test_terminal_ui.js
node tools/test_review.js
node tools/test_accounts.js
node tools/test_revisions.js
node tools/test_copy.cjs
python -m unittest tools.test_discover tools.test_release
~~~

Проверяйте изменения в отдельной временной рабочей копии. Для визуальных проверок проекта используется Google Chrome. Тесты Node проверяют код и контракты команд, а поведение системного WebView и установщика требует отдельной приёмки.

Серверные тесты записи требуют явного разрешения и изолированного приватного проекта. После проверки удалите созданные ресурсы, отзовите временный доступ и сверьте результат. Не прикладывайте к отчёту необработанные логи и конфигурацию окружения. Для сообщений об уязвимостях см. [SECURITY.md](SECURITY.md).
