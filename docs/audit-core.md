# Local Git core audit

This review covers Git commands, index operations, file access, local branches, Git Flow, rebase and conflict resolution. Networking and OAuth are reviewed separately.

## Fixes

| Priority | Observed risk | Change |
|---|---|---|
| P1 | A three-way merge overwrote an ignored file even with `--no-overwrite-ignore`. | Before merge, including Git Flow merges, and before starting rebase, check paths added in the target tree relative to HEAD. Stop on existing files, directories or links. Branch switching also uses `--no-overwrite-ignore`. |
| P1 | A selected file could turn into a directory, causing stage or unstage to affect descendants. | Check pathspec scope with `ls-files` before touching the index. Allow a directory for an already tracked gitlink. |
| P2 | Windows junctions could redirect a conflict write outside the repository. | Validate each path component for links and reparse points as in discovery. Enforce the 2 MiB limit on save as well as load. |
| P2 | Lossy decoding could change path names or conflict content. | Require valid UTF-8 for NUL-delimited records and blobs. Literal U+FFFD remains valid. |

## Boundaries and verification

`crates/core/src/git/process.rs` owns executable selection, environment cleanup, process execution and output limits. It clears pathspec variables and environment Git configuration overrides. User Git configuration, hooks, filters and credential helpers still apply. Use trusted working copies.

The audit run passed 15 isolated Windows integration tests and Clippy. Cases covered resuming a stopped rebase, a separate worktree, hunk staging, stale patches and local clone and push.

~~~sh
cargo test --locked -p egit-core --test git --test ops --no-fail-fast
cargo clippy --locked -p egit-core --all-targets --all-features -- -D warnings
~~~

P1. Other processes can change files between validation and Git execution. Intermediate rebase trees and other Git commands may handle collisions differently. Keep independent backups of untracked settings.

P2. File-to-directory replacements may trigger conservative rejection. Inspect affected paths before merging manually. Measure bulk staging on large repositories because each selected item is checked separately.

# Аудит локального Git-ядра

Проверены вызовы Git из общего ядра, работа с индексом и файлами, локальные ветки, Git Flow, rebase и разрешение конфликтов. Сетевые адаптеры и OAuth оцениваются отдельно.

## Исправления

| Приоритет | Риск и наблюдение | Изменение |
|---|---|---|
| P1 | В тесте трёхстороннего слияния Git заменил локальный игнорируемый файл даже с флагом `--no-overwrite-ignore`. | Перед merge, в том числе в Git Flow, и перед запуском rebase ядро проверяет пути, добавленные в целевом дереве относительно HEAD. При совпадении с существующим файлом, каталогом или ссылкой операция останавливается. При переключении веток используется `--no-overwrite-ignore`. |
| P1 | Если файл из списка правок стал каталогом, одиночный выбор пути мог подготовить вложенные файлы или снять их с индекса. | Проверка области pathspec через `ls-files` до изменения индекса. Для каталога допускается подготовка уже отслеживаемого gitlink. |
| P2 | Каталоги junction на Windows могли увести запись результата конфликта за пределы проекта. | Проверка компонентов пути по тем же признакам ссылок и reparse point, что в сканере. Ограничение результата редактора до 2 МиБ действует и при сохранении. |
| P2 | Подмена некорректных байтов символом замены могла менять имена файлов и текст конфликтов. | Для вывода с NUL-разделителем и чтения blob требуется UTF-8. Корректный символ U+FFFD в самом тексте поддерживается. |

## Границы ответственности

В `crates/core/src/git/process.rs` сосредоточены выбор исполняемого файла, настройка окружения, запуск процесса и пределы вывода. Переменные pathspec и переданное через окружение переопределение конфигурации Git очищаются. Процессу Git по-прежнему доступны пользовательские настройки, hooks, фильтры и credential helpers. Открывать следует доверенные рабочие копии.

## Проверки и остаточные риски

На Windows прошли 15 интеграционных тестов в изолированных каталогах и Clippy. В том числе проверены возврат после остановки rebase, работа с отдельным worktree, подготовка блоков, устаревшие правки, локальные clone и push.

~~~sh
cargo test --locked -p egit-core --test git --test ops --no-fail-fast
cargo clippy --locked -p egit-core --all-targets --all-features -- -D warnings
~~~

* P1. Предварительные проверки не исключают параллельную запись стороннего процесса между проверкой и запуском Git. Промежуточные деревья rebase и другие команды Git могут иметь собственное поведение при коллизиях. Локальные настройки, не попавшие в Git, требуют независимой резервной копии.
* P2. Проверка новых путей консервативна при замене каталога файлом или обратной замене. При коллизии следует проверить затронутые пути перед ручным слиянием.
* P2. Для больших репозиториев нужно отдельно измерить задержку дополнительных проверок при массовой подготовке. Сейчас каждая выбранная запись проходит независимую проверку.
