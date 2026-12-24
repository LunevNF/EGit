[English](#english) | [Русский](#russian)

<a id="english"></a>

# Find Git repositories for EGit

The scanner uses only the Python 3.10+ standard library. Pass one or more local root directories. Without roots, it prints usage information and exits.

```powershell
python tools/discover.py "D:\Sources" "D:\Worktrees"
python tools/discover.py "D:\Sources" --filter "feature/"
python tools/discover.py "D:\Sources" --json | Set-Content -Encoding ascii "$HOME\egit.json"
```

```sh
python3 tools/discover.py ~/src ~/worktrees --json > ~/egit.json
```

The filter matches a case-insensitive substring in the name, absolute path, branch or repository type. Results are sorted by path. Overlapping roots produce one entry per path. The scanner descends into working trees to find nested repositories. It skips the contents of `.git` directories and recognized bare repositories.

## Import format

```json
[
  {"name":"client","path":"/home/dev/src/client","branch":"feature/search","kind":"repository"},
  {"name":"release","path":"/home/dev/worktrees/release","branch":"@0123456789ab","kind":"worktree"}
]
```

All four fields are strings. The export is ASCII-compatible JSON with Unicode escapes. Exit status 0 means the scan completed, 1 means partial results with diagnostics on stderr, and 2 means invalid arguments. JSON from a partial scan can still be imported.

- `name` is the directory name. Use `path`, the absolute root path, to distinguish copies with the same name.
- `branch` is the local name from HEAD, including before the first commit. A detached HEAD appears as `@` followed by 12 SHA characters. A question mark means the branch is unknown.
- `kind` is `repository` for a regular checkout or `bare` for a repository without a working tree. For a `.git` pointer, the scanner infers `worktree` or `submodule` from the usual `worktrees` and `modules` paths, and uses `gitfile` otherwise. The pointer may be stale.

## Scope and limitations

The scanner lists names and checks file types. It reads at most 4,097 bytes per `.git` or `HEAD` marker in likely Git structures. It does not invoke Git or hooks, read source files, configuration, the index or history, verify repository integrity, count changes or contact a remote.

It skips symlinks, Windows reparse points including junctions, and UNC roots. If a `.git` file points outside the supplied roots, the working tree is listed with branch `?`. Include the main checkout as another root to resolve it. Unix mounts and mapped drives can point to network storage. Choose trusted local roots. The scanner cannot prevent a concurrent process from replacing a directory with a symlink between inspection and reading.

Exports include local paths and branch names. Store them outside your project and rescan before importing again.

## Test in isolated directories

```sh
python -m unittest tools.test_discover -v
```

Tests create temporary Git layouts for linked working trees, a submodule, a bare repository, duplicate roots and a symlink cycle. The symlink test skips systems where link creation is unavailable.

<a id="russian"></a>

# Поиск репозиториев для EGit

Сканер использует только стандартную библиотеку Python 3.10+. Укажите один или несколько локальных каталогов. Запуск без корней завершится с подсказкой.

```powershell
python tools/discover.py "D:\Sources" "D:\Worktrees"
python tools/discover.py "D:\Sources" --filter "feature/"
python tools/discover.py "D:\Sources" --json | Set-Content -Encoding ascii "$HOME\egit.json"
```

```sh
python3 tools/discover.py ~/src ~/worktrees --json > ~/egit.json
```

Фильтр ищет подстроку без учёта регистра в имени, полном пути, ветке или типе. Выдача отсортирована по пути. Пересекающиеся корни не создают дубликатов по пути. Сканер продолжает обход ниже рабочей копии. Содержимое служебных каталогов .git и найденных bare-репозиториев исключено из обхода.

## Формат импорта

```json
[
  {"name":"client","path":"/home/dev/src/client","branch":"feature/search","kind":"repository"},
  {"name":"release","path":"/home/dev/worktrees/release","branch":"@0123456789ab","kind":"worktree"}
]
```

Все четыре поля строковые. Вывод использует ASCII-совместимый JSON с Unicode-экранированием. Код завершения 0 означает завершённый обход, 1 — частичный результат с диагностикой в stderr, 2 — неверные аргументы. При коде 1 JSON остаётся пригодным для импорта.

- `name` — имя каталога. Для различения одноимённых копий используйте `path`, абсолютный путь к корню.
- `branch` — локальное имя из HEAD, в том числе до первого коммита, либо @ и 12 знаков SHA при detached HEAD. Знак ? означает, что ветку определить не удалось.
- `kind` — repository для обычной рабочей копии, bare для базы без рабочей копии, worktree и submodule для типовых указателей .git в worktrees и modules, gitfile для прочих указателей. Последние три варианта определяются эвристически по структуре пути. Сам указатель может быть устаревшим.

## Границы

Сканер не вызывает Git, не запускает хуки, не читает содержимое исходников, конфигурацию, индекс и историю. Он перечисляет имена, проверяет типы элементов и читает только маркеры .git и HEAD в предполагаемых структурах Git с лимитом 4097 байт на файл. Это снимок местоположений, без проверки целостности, числа изменений и связи с сервером.

Символические ссылки, точки повторной обработки Windows (в том числе junction) и UNC-корни пропускаются. Если файл .git указывает за пределы разрешённых корней, путь рабочей копии сохраняется с веткой ?. Для определения ветки добавьте корень с основной рабочей копией вторым аргументом. Обычные точки монтирования Unix и подключённые диски могут вести на сетевое хранилище. Используйте доверенные локальные корни. Обход не защищает от конкурентной подмены каталогов ссылками между проверкой и чтением.

В экспорт попадают локальные пути и имена веток. Сохраняйте его вне проекта. Для повторного импорта сделайте новый снимок.

## Проверка на изолированных каталогах

```sh
python -m unittest tools.test_discover -v
```

Тесты создают временные структуры Git, включая связанные копии, подмодуль, bare, дублирующиеся корни и цикл ссылок. Если ОС не разрешает создание символических ссылок, соответствующий тест помечается как пропущенный.
