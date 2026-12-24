# Source and distribution readiness

The initial private audit covered revision fdf9bf6. It published neither source nor packages.

## Privacy and history

The scan covered six commits and 195 distinct file objects across available branches and tags. Patterns included keys, common tokens, credentials in HTTP URLs, contacts and absolute paths. Credential-like URLs came from tests or examples. No apparent live credential was detected. Pattern scans cannot exclude arbitrary secrets, embedded content or build artifacts.

History contains an author address, an internal server and local paths. Current examples use generic data. The audit left history intact. Review old metadata before sharing it or start from a separate snapshot with verified authorship. Rescan the final tree and packages after setting OAuth defaults. Public client IDs and secret credentials require different handling.

## Dependencies and terms

Cargo.lock listed three workspace packages and 563 registry packages across targets and build tools. SHA-256 and license declarations were checked against [all registry archives](third-party.md). The set includes MIT, Apache-2.0, BSD-3-Clause, Unicode-3.0, Zlib, combinations and MPL-2.0. MPL packages include cssparser, cssparser-macros, dtoa-short, option-ext and selectors. Two r-efi versions offer LGPL-2.1-or-later alongside MIT and Apache-2.0. Offline locked metadata returned 563 external packages.

For each release target, distinguish build tools from shipped components, verify the actual texts, prepare notices and assess source availability requirements. Include bundled SQLite, system libraries, packagers and build environment components. Verify icon SVG provenance and record the generator version. See [LICENSE](../LICENSE) for EGit's own code. Debian metadata lists the GitHub noreply address and project homepage. Use GitHub Issues for support. The build includes the generated notices inside each package.

## RustSec snapshot

On 2026-12-24, `cargo audit --no-fetch` with cargo-audit 0.23.0 checked all 566 locked packages against [1691 RustSec advisories](https://github.com/RustSec/advisory-db/tree/b935532369496f94343cd356147c9516516e0f42). It reported zero known vulnerabilities and seven unmaintained package versions.

- [chrono](https://rustsec.org/advisories/RUSTSEC-2026-0543) 0.4.46 is in the normal dependency trees for both Windows x64 MSVC and Linux x64 GNU.
- [zbus_names](https://rustsec.org/advisories/RUSTSEC-2026-0371) 4.3.5, [zvariant](https://rustsec.org/advisories/RUSTSEC-2026-0370) 5.15.1 and [zvariant_derive](https://rustsec.org/advisories/RUSTSEC-2026-0372) 5.15.1 appear in the Linux tree. The derive crate is a procedural macro.
- The lockfile also includes zbus_names 3.0.0, zvariant 4.2.0 and zvariant_derive 4.2.0. These versions were absent from the normal trees for both targets.

Refresh the advisory database and repeat the scan before each release. Track upstream replacements for unmaintained dependencies. This check covers known RustSec entries only.

## Reproducing the inventory

Use Cargo and Python 3.11 or later at the repository root. Only fetching missing packages needs the network.

~~~sh
cargo fetch --locked
python tools/third_party.py
python tools/third_party.py --check
~~~

The generator verifies cached archives against Cargo.lock and reads declarations from Cargo.toml. Outputs are `docs/third-party.md` and `dist/THIRD_PARTY_NOTICES.txt`. Check mode compares without writing. Identical texts share a source list. Generation fails if a package lacks a document and a verified supplement. A source header alone is insufficient.

Inspect normal dependencies with `cargo tree --locked --offline --workspace --edges normal --target TARGET`. The current inventory includes 320 distinct texts. All 563 locked registry packages have documents. Of those, 36 use supplements. The notices include direct download links for the five unmodified MPL-2.0 packages. A dependency tree alone does not establish binary inclusion.

For packages with several license options the new supplements use MIT. The objc2 project links to MIT from its license document. The notices also include the same terms offline using the plain MIT text from ndk. Review the [upstream Apple SDK note](../licenses/objc2.txt) before distributing macOS builds.

The archives for libappindicator-sys and rsqlite-vfs include a revision but omit the repository URL. The inventory links those revisions to the upstream projects. Two winapi import library archives lack revision metadata. Every original file in them matched the [upstream tree](https://github.com/retep998/winapi-rs/tree/9497609ef44cc9bcd16cd2411c0ee6ccaf5483aa), including Cargo.toml.orig in place of Cargo's generated manifest. The comparison covered 1390 i686 and 1419 x86_64 files. The generator pins both archive checksums.

## Release controls

The manual Forgejo workflow defaults to Windows and Linux. The all option adds macOS. Preflight checks the SHA, clean checkout, absent dist directory and five Node suites. Publishing requires dev, explicit publish-preview and a matching revision. Each selected runner must return one nonempty archive and one installer. Downloads are compared byte for byte before opening the draft.

Local checks covered YAML structure, shell syntax, clean checkout success and rejection of incorrect SHA or stale dist. Offline Linux checks accepted valid four- and six-file sets and rejected incomplete or unknown sets. Live Forgejo matrix execution, publishing and signing were outside this test.

Verify expression support and artifact transfer on the target Forgejo instance. Pin external actions to reviewed revisions and isolate signing runners. Workflow variables alone cannot secure a machine signing key. Test installation, upgrade and removal on clean systems while preserving repositories and settings.

## Maintenance

Keep common Git operations and shell preferences in the shared core. Exercise input validation, denial, return paths and state changes in both views, especially when confirming writes or transferring context. Keep Ratatui rendering separate from command handling. Review [contribution criteria](../CONTRIBUTING.md) and [trust boundaries](../SECURITY.md).

# Готовность исходников и поставки

Срез локальной истории до изменений аудита — fdf9bf6. Репозиторий и пакеты в ходе проверки не публиковались. Для открытой поставки остаются нерешённые вопросы.

## История и приватность

Локально проверены шесть коммитов и 195 уникальных файловых объектов доступных веток и тегов. Для текстовых объектов проверены сигнатуры ключей, распространённых токенов, HTTP-адресов со встроенными паролями, контактов и абсолютных путей. Совпадения с адресами авторизации относятся к примерам и тестам. Явных действующих секретов по проверенным признакам не обнаружено. Поиск по шаблонам не исключает произвольных секретов, вложенных данных или следов в сборочных артефактах.

В истории есть адрес автора, внутренний адрес сервера и локальные пути. Документация текущего дерева использует обезличенные примеры. История не переписывалась. Перед открытием репозитория владелец должен проверить допустимость публикации прежних метаданных или выбрать отдельный публичный снимок с проверенным авторством. Проверку итогового дерева и пакетов нужно повторить после настройки OAuth для поставки. Идентификаторы публичных клиентов и секреты приложений требуют разного обращения.

## Компоненты и лицензии

В проверенном Cargo.lock три пакета рабочей области и 563 пакета реестра crates.io с контрольными суммами. Полный набор охватывает несколько ОС и инструменты сборки. Его состав отличается от компонентов конкретного бинарного файла.

- Проверены SHA-256 и декларации лицензий [всех 563 пакетов](third-party.md) по фактическим архивам Cargo. Среди них MIT, Apache-2.0, BSD-3-Clause, Unicode-3.0, Zlib, сочетания условий и MPL-2.0. В последней группе обнаружены cssparser, cssparser-macros, dtoa-short, option-ext и selectors. Для каждой платформы следует отделить инструменты сборки от реально поставляемых компонентов.
- После загрузки зависимостей cargo metadata --locked --offline вернул 563 внешних пакета. Для двух версий r-efi в декларации есть вариант LGPL-2.1-or-later наряду с MIT и Apache-2.0.
- До распространения нужно собрать перечень компонентов для каждой целевой сборки, сверить тексты условий, подготовить уведомления и проверить применимость требований о доступности исходников. Учесть bundled SQLite, системные библиотеки, упаковщики и компоненты сборочной среды. Для иконок проверить происхождение исходного SVG и задокументировать версию генератора.
- Условия для собственного кода закреплены в [LICENSE](../LICENSE). В метаданных Debian указаны адрес GitHub noreply и страница проекта. Для обращений используйте GitHub Issues. Сборка включает уведомления о лицензиях в каждый пакет.

## Проверка RustSec

24 декабря 2026 года команда `cargo audit --no-fetch` с cargo-audit 0.23.0 проверила 566 пакетов из Cargo.lock по [1691 записи RustSec](https://github.com/RustSec/advisory-db/tree/b935532369496f94343cd356147c9516516e0f42). Известных уязвимостей не обнаружено. Семь предупреждений относятся к версиям пакетов без сопровождения.

- [chrono](https://rustsec.org/advisories/RUSTSEC-2026-0543) 0.4.46 входит в граф обычных зависимостей Windows x64 MSVC и Linux x64 GNU.
- [zbus_names](https://rustsec.org/advisories/RUSTSEC-2026-0371) 4.3.5, [zvariant](https://rustsec.org/advisories/RUSTSEC-2026-0370) 5.15.1 и [zvariant_derive](https://rustsec.org/advisories/RUSTSEC-2026-0372) 5.15.1 встречаются в графе Linux. Последний пакет содержит процедурный макрос.
- В Cargo.lock также входят zbus_names 3.0.0, zvariant 4.2.0 и zvariant_derive 4.2.0. Эти версии отсутствовали в графах обычных зависимостей обеих платформ.

Перед каждым выпуском следует обновить базу и повторить проверку. Для пакетов без сопровождения нужно отслеживать варианты замены. Проверка охватывает только известные записи RustSec.

## Воспроизводимый перечень уведомлений

Используйте Python 3.11+ и Cargo из корня проекта. Только первая команда требует загрузки недостающих пакетов. Генератор читает архивы локального кэша, проверяет их по Cargo.lock и извлекает декларации из Cargo.toml.

~~~sh
cargo fetch --locked
python tools/third_party.py
python tools/third_party.py --check
~~~

Получаются docs/third-party.md и dist/THIRD_PARTY_NOTICES.txt. Флаг --check сравнивает отчёт с текущим составом без записи. Совпадающие тексты хранятся один раз со списком источников. Если у пакета нет документа и проверенного дополнения, генератор останавливается. Одного заголовка исходного файла недостаточно.

Обычные зависимости проверяются командой `cargo tree --locked --offline --workspace --edges normal --target TARGET`. В перечне 320 уникальных текстов. Документы есть для всех 563 пакетов реестра, в том числе для 36 пакетов с дополнениями. В уведомлениях приведены прямые ссылки на архивы пяти неизменённых пакетов под MPL-2.0. Граф сборки сам по себе не доказывает включение кода в бинарный файл.

Для новых дополнений с несколькими вариантами лицензии выбран MIT. Проект objc2 ссылается на MIT в своём документе. Для чтения без сети добавлен тот же текст MIT из ndk. Перед выпуском для macOS нужно отдельно изучить [оговорку авторов об Apple SDK](../licenses/objc2.txt).

В архивах libappindicator-sys и rsqlite-vfs есть ревизия без адреса репозитория. В отчёте указаны ссылки на эти ревизии в исходных проектах. В двух архивах библиотек импорта winapi отсутствуют сведения о ревизии. Все исходные файлы совпали с [деревом проекта](https://github.com/retep998/winapi-rs/tree/9497609ef44cc9bcd16cd2411c0ee6ccaf5483aa). Сравнение охватило 1390 файлов i686 и 1419 файлов x86_64, включая Cargo.toml.orig вместо сгенерированного манифеста Cargo. Генератор проверяет зафиксированные контрольные суммы обоих архивов.

## Сборка и контроль выпуска

Ручной workflow Forgejo по умолчанию собирает Windows и Linux. Вариант all добавляет macOS. До сборки проверяются SHA, чистота дерева, отсутствие старого dist и пять наборов тестов Node. Публикация требует dev, явного режима publish-preview и совпадения исходной ревизии. Для каждого выбранного раннера требуется один непустой архив и один установщик. Перед открытием черновика файлы скачиваются и сравниваются побайтово.

Локально проверены структура YAML, синтаксис shell-сценариев, успешный запуск проверки на чистой копии и отказ при неверном SHA и старом dist. В изолированном Linux без сети проверены выбор четырёх и шести файлов и отклонение неполных либо неизвестных наборов. Новая проверка не запускала реальную матрицу Forgejo, публикацию или подпись.

Перед публичным выпуском следует проверить совместимость выражений и передачи артефактов на установленном Forgejo, закрепить внешние Actions по проверенным ревизиям и разделить доверенные раннеры подписи и обычные сборки. Доступ к ключу подписи на машине нельзя ограничить одной проверкой переменных workflow. Установку, обновление и удаление проверять на чистых системах с сохранением пользовательских репозиториев и настроек.

## Сопровождение

Пользовательские настройки оболочки и команды Git используют общее ядро. Регрессии наиболее вероятны на границе Rust и двух встроенных представлений, особенно при передаче контекста и подтверждении записи. Для новых операций полезны парные проверки входных параметров, отказа, возврата и обновления состояния. В Ratatui стоит разделять отрисовку панелей и обработку команд по сценариям при следующих изменениях. Критерии проверки и границы доверия изложены в [CONTRIBUTING.md](../CONTRIBUTING.md) и [SECURITY.md](../SECURITY.md).
