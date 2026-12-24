# EGit prototype parity

Reference revision da14798 contains the [workspace](../prototype/index.html), [terminal](../prototype/terminal.html) and [context menu](../prototype/shell.html). The implementation uses real Git data.

## Evidence

Chrome checks at 950 x 768, 1366 x 768 and 1920 x 921 covered history and comparison. Esc restored focus to the selected revision. In the 1366 x 768 built-in console the lower panels start at y=401 and end at y=677. File rows are 35 px tall. The end of the project path stays visible. Filtering all commits out disables cherry-pick on the hidden selection. The two extra toolbar actions and real repository data differ from the mockup.

- The initial native build included the original desktop, history, setup and terminal CSS with line endings normalized. The [desktop grid](design-system.md) now uses shared dimensions. Additional styles and actions affect final layout.
- Chrome checks at 1920 by 921 covered the editor, A/B and Esc with captured core data. At 1366 by 768, opening the palette from the catalog, pinning two revisions, selecting src/main.rs in terminal view and returning to GUI preserved both SHAs and file 4 of 4.
- `node tools/test_native_ui.js` covered separate catalog and palette queries, patches, blame, graph and command contracts.
- A 128 by 36 Ratatui snapshot showed path, branch, 21-day activity, four panels, clock and commands. Comparing da14798 and c8c5bf8 opened README.md among 46 files.
- At width 1366 the context-menu scenario entered the default terminal view, survived reload and opened Git Flow and rebase via Ctrl+K. Project setup, hosting, review and conflict editing are also available there. Tests exercised both default shell choices, reordering three commits, cancelling rebase, selecting src/catalog.rs in review and returning with Esc.
- Windows menu scripts and routing cover path history, blame, HEAD comparison, stage, unstage, nested or changed project discovery and initialization.
- [Provider checks](acceptance.md) covered OAuth, PRs or MRs, releases and cleanup on GitHub.com, GitLab.com and Forgejo, a GitHub line comment and read-only PR, patch, comments and CI on [rust-lang/rust 168145](https://github.com/rust-lang/rust/pull/168145).

## Limits

Ratatui uses terminal cells. Font size, branding and graph strokes depend on the terminal. Initialization sets the first branch. Template choice and publishing are separate actions. Request cards show request status. CI checks have a separate command and Builds opens the server CI page. Reloading a context-menu launch restores the last path without repeating index changes. Quoted UTF-8 and renames were tested in Ratatui.

Chrome fixtures cannot verify every system WebView behavior. Exercise all themes, sizes, platforms and OS menus with real repositories. Self-hosted coverage is partial.

# EGit - проверка соответствия

Эталон — [рабочая область](../prototype/index.html), [консоль](../prototype/terminal.html) и [ПКМ](../prototype/shell.html) на da14798. Сравнение учитывает реальные данные Git вместо демонстрационных значений.

## Что проверено

В Chrome на размерах 950 x 768, 1366 x 768 и 1920 x 921 проверены история и сравнение. Esc вернул фокус выбранной ревизии. Во встроенной консоли на 1366 x 768 нижние панели расположены между y=401 и y=677. Высота строки файла 35 пикселей. Конец пути проекта остаётся видимым. При пустом результате поиска нельзя выполнить cherry-pick скрытого коммита. От макета отличаются две дополнительные команды и реальные данные репозитория.

| Сценарий | Результат и границы проверки |
|---|---|
| Оформление | В первоначальную нативную сборку вошли исходные desktop.css, history.css, setup.css и terminal.css. Сейчас размеры GUI задаёт [дизайн-система](design-system.md). Проверено включение содержимого после нормализации переводов строк. Дополнительные правила и команды могут влиять на итоговую компоновку. |
| GUI и встроенная консоль | Основной исполнитель сравнил эталон в Google Chrome при 1920×921 и проверил редактор, A/B и возврат Esc на снимке данных ядра. При 1366×768 прошёл путь из каталога через Ctrl+K, закрепил A/B в истории, открыл TUI, выбрал src/main.rs и вернулся по GUI. Сохранились оба SHA и позиция «Файл 4 из 4». |
| Автопроверки | Прошёл `node tools/test_native_ui.js`. У каталога и палитры Ctrl+K независимые поля поиска. Проверены разбор патча, отображение авторства, граф и контракты команд. |
| Терминал Ratatui | В снимке 128×36 видны путь, ветка, активность за 21 день, четыре панели, часы и команды. В сравнении da14798 -> c8c5bf8 выбранный README.md открывается среди 46 файлов. |
| Оболочка по умолчанию | Основной исполнитель в Chrome при ширине 1366 проверил переход из сценария ПКМ в выбранную по умолчанию TUI, перезагрузку, Git Flow и открытие rebase через Ctrl+K без перехода в GUI. Встроенная консоль открывает также мастер проекта, сервер, ревью и редактор конфликтов внутри текущей оболочки. |
| Меню Windows | В скрипте и маршрутизации приложения есть история пути, авторы, сравнение с HEAD, добавление и снятие с индекса, поиск вложенных и изменённых проектов, инициализация. |
| Терминальные диалоги | В Chrome на тестовых данных проверены перестановка трёх коммитов и отмена rebase, выбор строки src/catalog.rs в ревью и возврат через Esc. Проверены оба направления переключения оболочки по умолчанию. |
| Серверы | По отчёту основного исполнителя на временных проектах GitHub.com, GitLab.com и Forgejo проверены OAuth, PR/MR и релизы с очисткой тестовых данных. Для [GitHub rust-lang/rust №168145](https://github.com/rust-lang/rust/pull/168145) проверено чтение PR, патча, комментариев и CI. |

## Что ограничивает соответствие

* В отдельном терминале Ratatui используется символьная сетка. Размеры шрифта, логотип и линии графа зависят от терминала. Имя первой ветки задаётся при инициализации. Выбор шаблона и публикация доступны отдельными действиями.
* Карточки PR/MR показывают состояние запроса. Для просмотра проверок CI предусмотрена отдельная команда. Команда сборок открывает страницу CI для запуска на сервере.
* Исправлена перезагрузка встроенной консоли после перехода из ПКМ. Вкладка хранит последний путь без повторного запуска действий с индексом. Для Ratatui проверены экранированные UTF-8 пути и переименования.
* Chrome со снимком данных не подтверждает работу каждого сценария в системном WebView. Для подтверждения полного соответствия нужны прогоны всех тем, размеров, платформ и системных меню с реальными репозиториями. Проверка записи на GitHub.com также включала комментарий к строке. Варианты собственных установок проверены частично.
