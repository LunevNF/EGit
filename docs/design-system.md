# EGit desktop design system

The primary path starts in the project catalog. Select a repository, pick A and B in history, open a changed file, then return to the graph. The selected file and revision pair belong to the application state. Layout must keep the graph, file picker and patch controls reachable at each step.

## Dimensions

The shared properties live in [desktop.css](../crates/gui/ui/desktop.css). [history.css](../crates/gui/ui/history.css) controls graph columns. [native.css](../crates/gui/ui/native.css) applies the same spacing to operations, blame and patch headers. The palette and theme picker have independent styling.

| Property | CSS pixels | Usage |
|---|---:|---|
| `--stroke` | 1 | Panel separators use `--divider` and the current theme's `--line`. Only one panel draws each shared edge. |
| `--indicator` | 3 | Active file, commit and selected change |
| `--gap-sm`, `--gap`, `--gap-lg` | 4, 8, 12 | Related controls, columns and control groups |
| `--inset` | 16 | Panel padding. It falls to 12 at 1400 and 8 at 880. |
| `--toolbar` | 56 | Window header, history filters, comparison title, editor toolbar and first file pane row |
| `--subbar` | 42 | Graph columns, change sides and file tools. A comparison starts with Back, then its title. |
| `--control-height` | 36 | Main action buttons and inputs |
| `--list-row` | 40 | File rows, comparison slots and editor and graph footers |
| `--commit-row` | 50 | Matches the graph SVG in `history.js`. Change the edge endpoints and node centers together with this value. |
| `--statusbar` | 28 | Application status and shortcuts |

At the 900 by 600 minimum desktop size the navigation takes 80 pixels. The file panel uses 268 pixels, leaving 552 for the reader. History reserves 335 for the inspector. At 1090 pixels and below, the graph keeps A/B, branch lines, title and SHA. Full metadata stays available in the inspector. Narrower browser views stack history and details at 880 pixels, and move file navigation below the reader at 700. Long code lines scroll inside the reader unless wrapping is enabled.

## Dialog controls

[Dialog controls](../crates/gui/ui/dialog-controls.css) is shared by the GUI, windowed console and setup shadow root. For a command, use `dialogAction` in [common.js](../crates/gui/ui/common.js) or apply the `dialog-action` class to a button with its own handler. Put adjacent commands in `dialog-actions`. Reserve `primary` for the main action. Keep labels and connection status as text. Use a visible surface and border on secondary commands even before hover. Hover, focus and press change paint only.

Use `--control-face`, `--control-edge`, `--control-fg`, `--control-accent`, `--control-hover` and `--control-down` from the active theme. A row shares `--field-size` (34 px on desktop, 38 px in setup, console density in terminal windows) and `--control-gap` (8 px). Put aligned form fields in one grid with one shared action column. At 540 px and below stack the controls. Keep list items, diff lines, palette swatches and dropdown options out of the action group.

Run `node tools/test_design_system.js` for structural checks. Verify alignment, clipping, focus and hover in Chrome with narrow and wide layouts, both writing directions and long labels. Check the URL and destination in the clone dialog have equal inline bounds with and without a protocol selector.

## Checks

Run `node tools/test_design_system.js` and `node tools/test_native_ui.js`. They check prototype colors, typography, width thresholds, shared separators, graph row height and remaining title width. These are source checks. Verify actual rendering at 900 by 600, 1366 by 768 and 1920 by 1080 with long paths, large line numbers and one or many files. Check keyboard focus, scroll position and selection after returning from comparison. See [visual parity](parity.md).

# Дизайн-система настольного EGit

Основной путь начинается в каталоге. Пользователь открывает репозиторий, выбирает A и B в истории, просматривает файл и возвращается к графу. Выбор коммитов и позиция файла хранятся в состоянии приложения. На каждом шаге должны оставаться доступны граф, выбор файла и управление просмотром.

## Размеры

Общие переменные заданы в [desktop.css](../crates/gui/ui/desktop.css). [history.css](../crates/gui/ui/history.css) управляет колонками графа, [native.css](../crates/gui/ui/native.css) применяет общие отступы к операциям, авторству строк и заголовкам блоков. Палитры и выбор темы оформляются отдельно.

| Переменная | Пиксели CSS | Применение |
|---|---:|---|
| `--stroke` | 1 | Общую границу рисует одна из панелей через `--divider` с цветом `--line` текущей темы. |
| `--indicator` | 3 | Активный файл, коммит и выделенная правка |
| `--gap-sm`, `--gap`, `--gap-lg` | 4, 8, 12 | Соседние кнопки, колонки и группы действий |
| `--inset` | 16 | Отступ панели. При ширине до 1400 уменьшается до 12, до 880 до 8. |
| `--toolbar` | 56 | Шапка окна, фильтры истории, заголовок сравнения, панель редактора и первая строка списка файлов |
| `--subbar` | 42 | Названия колонок, стороны сравнения, инструменты файлов. При сравнении сверху располагается кнопка возврата, затем заголовок. |
| `--control-height` | 36 | Основные кнопки и поля ввода |
| `--list-row` | 40 | Строки файлов, ячейки A/B и нижние панели графа и редактора |
| `--commit-row` | 50 | Высота SVG графа из `history.js`. Менять вместе с координатами линий и центрами узлов. |
| `--statusbar` | 28 | Строка состояния и быстрые действия |

В минимальном окне 900 на 600 навигация занимает 80 пикселей. Список файлов занимает 268, для редактора остаётся 552. В истории панель сведений занимает 335. При ширине до 1090 в графе остаются A/B, ветки, заголовок и SHA. Другие сведения доступны справа. При ширине до 880 в браузере сведения перемещаются под граф, до 700 список файлов оказывается под редактором. При отключённом переносе длинные строки прокручиваются внутри редактора.

## Элементы управления в диалогах

[Общие стили диалогов](../crates/gui/ui/dialog-controls.css) подключены в GUI, оконной консоли и изолированной разметке мастера. Для команды используйте `dialogAction` из [common.js](../crates/gui/ui/common.js) или класс `dialog-action` у кнопки со своим обработчиком. Для группы команд используйте `dialog-actions`, для основного действия добавьте `primary`. Подписи и статус подключения остаются текстом. Кнопки вторичных действий имеют видимые фон и границу в покое. Наведение, фокус и нажатие меняют только окраску.

Цвета задают переменные темы `--control-face`, `--control-edge`, `--control-fg`, `--control-accent`, `--control-hover` и `--control-down`. Высоту строки задаёт `--field-size` (34 пикселя в GUI, 38 в мастере, в оконной консоли зависит от плотности). Зазор `--control-gap` равен 8 пикселям. Выравнивайте поля в общей сетке с одной колонкой действий. При ширине 540 пикселей и меньше располагайте элементы друг под другом. Строки списков и диффа, образцы тем и варианты выпадающих меню сохраняют собственное оформление.

Проверяйте структуру через `node tools/test_design_system.js`. В Chrome проверяйте выравнивание, обрезку текста, фокус и наведение при узком и широком окне, с длинными подписями и обоими направлениями письма. У полей адреса и пути в окне клонирования должны совпадать обе границы в режимах с выбором протокола и без него.

## Проверки

Запустите `node tools/test_design_system.js` и `node tools/test_native_ui.js`. Они проверяют цвета и шрифты прототипа, пороги ширины, разделители, высоту графа и оставшуюся ширину заголовка по исходникам. Для визуальной проверки нужны окна 900 на 600, 1366 на 768 и 1920 на 1080 с длинными путями, большими номерами строк и разным количеством файлов. После возврата из сравнения проверьте фокус клавиатуры, прокрутку и выбор. См. [сверку с прототипом](parity.md).
