# EGit source release audit

Keep the current binaries for internal testing. Start the public repository from a reviewed snapshot and preserve the private history separately.

## Architecture

CLI, Tauri and Ratatui call egit-core. The core validates server URLs, runs OAuth and stores sessions. Clients select profiles and display progress. Both Tauri shells share dialogs. The standalone terminal has its own controls.

- [Local Git](audit-core.md). Two data loss scenarios were fixed. A concurrent process may still modify the tree between validation and execution.
- [Interfaces](audit-ui.md). Both web views share patch parsing. Ratatui reads patches in a background worker. Measure repository loading and history latency on large trees before moving more operations off the input thread.
- String commands and responses make the interface fragile. Prefer typed requests and responses with a CLI adapter when changing this API, starting with writes and authorization states. Cover existing behavior with routing tests and real Git repositories.
- A session is scoped to provider, HTTPS endpoint and client ID. Switching profiles and cancelling invalidate pending authorization in this process. Test concurrent refresh and logout across processes. Local logout leaves the server grant intact.

## Before distributing packages

1. See [LICENSE](../LICENSE) for terms and attribution. Build without internal server variables.
2. Finish the [distribution audit](audit-distribution.md), including missing license texts, vulnerability checks, a clean checkout and final packages.
3. Run [acceptance tests](acceptance.md) on clean Windows and Linux desktops with credential storage and signed builds. Check [visual parity](parity.md) at real window sizes and run CI on the intended runners.

# Аудит EGit перед открытием исходников

Решение по текущему срезу — оставить предварительные сборки для внутренней проверки. Историю частного репозитория не переносить в публичный автоматически.

## Архитектура

Общая граница для CLI, Tauri и Ratatui проходит через egit-core. Состояние OAuth, хранение сеансов и проверка адресов сервера принадлежат ядру. Оболочки отвечают за выбор профиля и показ прогресса. Встроенный терминальный режим делит диалоги с GUI. Нативный терминал от них независим.

- [Операции Git](audit-core.md). Исправлены две возможности потери данных. Проверки перед выполнением команды Git не защищают от одновременного изменения дерева другим процессом.
- [Оболочки](audit-ui.md). Разбор патчей унифицирован для двух веб-интерфейсов. Нативный терминал загружает патчи в фоне. Для больших деревьев нужно измерить задержки открытия проекта и чтения истории.
- Слабая граница между ядром и оболочками — строковые команды и ответы. При следующем изменении API стоит заменить строки на типизированные запросы и ответы с адаптером для CLI. В первую очередь это касается операций записи и состояний OAuth. До миграции контракт проверяют тесты маршрутов и реальных Git-репозиториев.
- Вход привязан к провайдеру, HTTPS-адресу и идентификатору клиента. Смена профиля и отмена прерывают ожидающий запрос в текущем процессе. Синхронизация обновления токенов между разными процессами и гонки выхода с обновлением требуют отдельных проверок. Выход на устройстве не отзывает серверное разрешение.

## Перед выпуском пакетов

1. Лицензия и авторство указаны в [LICENSE](../LICENSE). Публичная история начинается с отдельного снимка. Собрать публичный вариант без переменных внутреннего сервера.
2. Завершить [проверку зависимостей и поставки](audit-distribution.md), включая ручной разбор отсутствующих текстов лицензий, сканирование уязвимостей, проверку чистого дерева и конечных пакетов.
3. Провести [приёмку](acceptance.md) на чистой Windows и Linux с рабочим столом, проверить системные хранилища и подписанные сборки, пройти [визуальную сверку](parity.md) на реальных размерах. Проверить CI на целевых раннерах.
