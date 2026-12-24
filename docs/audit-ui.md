# EGit interface audit

Tauri hosts the GUI and terminal view. The standalone `egit-tui` uses Ratatui. All three call one core. See [prototype checks](parity.md).

## Fixes

- P1. Different patch parsers could target an incorrect path or hunk. Both Tauri shells use common.js for Git paths, deletes and file boundaries. The terminal view verifies the target before submission. Only LF starts a new header.
- P1. Bulk staging now stops on the first failure and reports the affected file and completed count. Successful index updates remain in place.
- P2. Unified diff preserves deletion and addition runs. Returning to a loading file updates the active view when its response arrives.
- P2. S opens sign-in in Ratatui without a repository. GitHub waits automatically after showing the code. Esc requests cancellation. The same menu supports private server configuration, status and username checks.
- P2. A late close event from Ctrl+K could remove the cancellation handler in Accounts. Both Tauri shells check the active dialog and discard late codes after cancellation.

Run the Node tests `tools/test_native_ui.js`, `tools/test_terminal_ui.js`, `tools/test_review.js` and `tools/test_accounts.js`, plus `cargo test --locked -p egit-tui`. Authorization tests use simulated IPC or transport, including external token and repository-free cases.

## Layout and patch contract

The [design system](design-system.md) keeps the prototype palette and type sizes while aligning the desktop grid. The GUI shows local status and opens shell settings from the footer. The terminal view adds a palette and preferences. Compare both sides of the 951 and 1399 pixel spacing breakpoints and the 1150 pixel F7 hint threshold with long paths and file switches. This source review did not capture screenshots.

[Six shared samples](../crates/tui/fixtures/patches.json) cover renames, quoted UTF-8, adds, deletes, embedded Unicode separators and missing final newlines. Run `node tools/test_review.js` and `cargo test --locked -p egit-tui shared_patch_parity`. Verify paths, counts, hunk index, side, new and old review positions. Binary changes and unchanged copies have no review target. The fixtures exposed Ratatui truncating `image b/x.png` to `x.png`. The parser now checks both halves of identical path pairs and uses explicit copy headers. Both test paths passed. Combined merge patches and non-UTF-8 paths remain outside the samples.

## Remaining checks

- P1. Verify interactive sign-in, restart, logout, cancellation, unavailable credential store and occupied callback port on each target.
- P2. Measure repository opening and history latency on large working trees. Ratatui uses one patch worker and keeps only the latest queued selection. GUI reads the selected patch and separate numstat counters. Switch projects before a pending read completes.
- P2. Tauri scripts depend on shared state and load order. Check history, A/B, file selection, shell switch and return in the packaged WebView at both narrow and wide sizes. Confirm both SHAs, file, focus and keyboard actions.

# Аудит интерфейсов EGit

В окне Tauri есть графический интерфейс и терминальное представление. Отдельный исполняемый файл `egit-tui` рисует экран через Ratatui. Все три клиента вызывают общее ядро. Сравнение макетов и ручные проверки описаны в [чеклисте соответствия](parity.md).

## Устранённые дефекты

| Приоритет | Сценарий и исправление | Проверка |
|---|---|---|
| P1 | Разные разборщики патчей могли выбрать неверный путь или номер блока. Обе оболочки Tauri используют `common.js` для разбора имён Git, удалений и границ файлов. Встроенный терминал проверяет путь перед отправкой блока. Переносы внутри исходного текста, кроме LF, не начинают новый заголовок. | `node tools/test_native_ui.js`, `node tools/test_terminal_ui.js`, `node tools/test_review.js` |
| P1 | Массовая индексация могла завершиться частично без ясного результата. Общая функция `stageFiles` останавливается на ошибке, сообщает имя файла и число выполненных операций. Ранее выполненные команды Git сохраняют результат. | Тесты двух оболочек Tauri |
| P2 | Единый diff перемешивал серии удалений и добавлений. При быстром возврате в тот же файл индикатор загрузки мог остаться на экране. В `editor.js` восстановлены порядок строк Git и обновление активного файла после получения ответа. | `node tools/test_native_ui.js` |
| P2 | В Ratatui вход GitHub требовал отдельной команды подтверждения. Теперь S -> Войти работает без проекта. После выдачи кода запускается ожидание, Esc запрашивает отмену. В том же меню доступны настройка частного сервера, статус и проверка имени. | `cargo test --locked -p egit-tui` с подменой вызова авторизации и проверкой содержимого экрана |
| P2 | При переходе Ctrl+K -> Аккаунты запоздалое событие закрытия палитры могло снять обработчик отмены входа. Обе оболочки Tauri проверяют активное окно. Если код GitHub пришёл после отмены, ожидание не запускается. | `node tools/test_accounts.js` с подменой IPC, включая вход без проекта и профиль из окружения |

## Сверка с прототипом по исходникам

Изначально четыре таблицы стилей совпадали с прототипом после нормализации переводов строк. Теперь [дизайн-система](design-system.md) сохраняет базовые цвета и шрифты GUI, а размеры панелей определяют общие переменные. Реальный GUI показывает локальный статус вместо демонстрационного и открывает настройки оболочки из нижней панели. Встроенная консоль добавляет в шапку палитру команд и выбор оболочки. В диапазоне 951–1399 пикселей `terminal-tools.css` уменьшает отступы кнопок. При ширине до 1150 пикселей `native.css` скрывает подсказку F7 в редакторе с доступной индексацией блока. Для визуальной сверки важны обе стороны этих порогов, длинные пути и смена выбранного файла. В этой проверке сопоставлялись исходники, снимки экрана не делались.

## Единый набор патчей

[Шесть файлов одного патча](../crates/tui/fixtures/patches.json) проверяются командами `node tools/test_review.js` и `cargo test --locked -p egit-tui shared_patch_parity`. Обе проверки сверяют путь, количество добавлений и удалений, порядковый номер блока и адрес строки ревью, включая сторону и старый номер строки. Для двоичных файлов и копий без изменений строка для ревью не создаётся. Среди образцов есть переименования, экранированный UTF-8, добавление, удаление, разделитель Unicode в исходном коде и отсутствие перевода строки в конце файла.

Проверка воспроизвела ошибку Ratatui при разборе двоичного файла `image b/x.png`. Разделитель внутри имени обрезал путь до `x.png`. Теперь для совпадающих имён проверяются обе половины заголовка, для копии используются поля `copy from` и `copy to`. Проверки проходят в обоих клиентах. Совмещённый diff слияния и пути вне UTF-8 этими образцами не покрыты.

## Оставшиеся проверки и риски

| Приоритет | Где проявляется | Как проверить |
|---|---|---|
| P1 | Интерактивный вход зависит от браузера, хранилища ОС и доступности локального порта. Тесты Ratatui с подменой транспорта не доказывают сохранение токена после перезапуска. | На каждой поддерживаемой ОС войти в тестовую учётную запись, проверить имя после перезапуска, выйти и повторить проверку. Отдельно отменить вход до подтверждения, проверить недоступное хранилище и занятый порт. |
| P2 | Открытие проекта и чтение истории в Ratatui могут задержать обработку клавиатуры. Патчи в Ratatui обрабатывает один фоновый поток с очередью последнего выбора. GUI запрашивает патч текущего файла и отдельно получает счётчики остальных файлов через numstat. | Измерить задержки на крупном дереве и проверить смену проекта при незавершённой загрузке патча. |
| P2 | Скрипты Tauri используют общие переменные и порядок загрузки, а тесты Node не проверяют реальную отрисовку WebView. | В собранном приложении пройти историю -> A/B -> файл -> смена оболочки -> возврат. Проверить обе SHA, файл, фокус и доступность кнопок клавиатурой на узком и широком экране. |
