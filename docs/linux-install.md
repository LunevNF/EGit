# Linux desktop integration

## English

The full Debian package installs **EGit** and **EGit TUI** in the application menu. Start either entry to set up your desktop shortcut and the Nautilus **Scripts** menu. For immediate setup, run `egit-desktop install` in your own desktop session. The standalone terminal package has no desktop components.

For the portable archive, extract everything to a permanent directory and run `./egit-desktop install` there. Use the same path for updates. Python 3.9 or later and standard Linux utilities are required. The helper registers launchers for the extracted programs. It does not copy the executables into system directories.

All three options are enabled by default. To opt out before first launch, run the helper with any combination of the following options. For example, `egit-desktop install --no-desktop --no-nautilus` keeps only the application menu.

| Option | Effect |
| --- | --- |
| `--no-menu` | Skip portable application launchers or hide Debian application entries for this user. |
| `--no-desktop` | Skip the desktop shortcut. |
| `--no-nautilus` | Skip the Nautilus menu. |

Use the helper without sudo. It reads `XDG_CONFIG_HOME` and `XDG_DATA_HOME`, falling back to `~/.config` and `~/.local/share`. The shortcut goes in the existing XDG desktop directory, or `~/Desktop` if no other location is configured. A disabled desktop directory is respected. Your desktop environment may require enabling desktop icons or allowing launch manually. Nautilus icon display depends on GVfs metadata support. Select one local file or folder in Nautilus and open **Scripts**, then **EGit**.

The Nautilus menu follows your chosen EGit language. With no valid manual choice it checks `LANGUAGE`, `LC_ALL`, `LC_MESSAGES` and `LANG` in order, and falls back to English. Regional variants are supported. Menu labels update on the next launch from the application menu or the next Nautilus action. Use `egit-desktop refresh` to update them immediately without enabling disabled components.

EGit checks file hashes before replacing or deleting its own entries. It stops on a conflicting file or a menu managed by an older installer. Preserve your customizations and remove the old integration using the previous version before moving or switching installations.

Before removing the full Debian package, run `egit-desktop remove` in each account that enabled integration. Then run `sudo apt remove mysoft-egit`. For a portable copy, run `./egit-desktop remove` before deleting the directory. A disabled preference remains in `MySoft/EGit/desktop-integration.json` under the configuration directory to avoid recreating shortcuts. Run `install` to enable integration again. Package removal alone does not edit home directories. EGit does not start at login.

## Русский

Полный пакет Debian добавляет **EGit** и **EGit TUI** в меню приложений. При первом запуске любого из этих пунктов появятся ярлык на рабочем столе и команды в меню **Сценарии** файлового менеджера Nautilus. Чтобы установить их сразу, выполните `egit-desktop install` от своего пользователя в графическом сеансе. Отдельный терминальный пакет не устанавливает элементы рабочего стола.

Распакуйте переносную версию целиком в постоянную папку и выполните в ней `./egit-desktop install`. При обновлении оставьте тот же путь. Нужны Python 3.9 или новее и стандартные утилиты Linux. Ярлыки ведут к распакованным программам. Установщик не копирует их в системные каталоги.

По умолчанию включены все три компонента. До первого запуска можно отключить любой из них. Например, команда `egit-desktop install --no-desktop --no-nautilus` оставит только меню приложений.

| Параметр | Действие |
| --- | --- |
| `--no-menu` | Пропустить меню приложений переносной версии или скрыть системные пункты Debian для текущего пользователя. |
| `--no-desktop` | Пропустить ярлык на рабочем столе. |
| `--no-nautilus` | Пропустить меню Nautilus. |

Запускайте настройку без sudo. Установщик учитывает `XDG_CONFIG_HOME` и `XDG_DATA_HOME`. Стандартные пути равны `~/.config` и `~/.local/share`. Ярлык появится в существующем каталоге рабочего стола XDG или в `~/Desktop`, если другой путь не задан. Отключённый рабочий стол остаётся отключённым. Некоторые графические оболочки требуют разрешить запуск ярлыка или включить показ значков. Отображение значков в Nautilus зависит от поддержки метаданных GVfs. Для вызова команд выделите один локальный файл или папку, откройте меню **Сценарии** и выберите **EGit**.

Меню Nautilus использует выбранный язык EGit. Если язык не выбран или настройка некорректна, установщик последовательно проверяет `LANGUAGE`, `LC_ALL`, `LC_MESSAGES` и `LANG`. Поддерживаются региональные варианты. Если подходящий язык не найден, используется английский. Названия обновятся при следующем запуске из меню приложений или вызове команды Nautilus. Чтобы обновить их сразу и сохранить отключённые компоненты, выполните `egit-desktop refresh`.

Перед обновлением и удалением своих файлов EGit сверяет их контрольные суммы. Если файл изменён или меню установлено старой версией, настройка остановится. Сохраните собственные правки и снимите старую интеграцию предыдущей версией перед переносом или сменой установки.

Перед удалением полного пакета Debian выполните `egit-desktop remove` в каждом профиле, где настраивали интеграцию. Затем выполните `sudo apt remove mysoft-egit`. Для переносной копии выполните `./egit-desktop remove` до удаления папки. В каталоге настроек сохраняется отметка об отключении в `MySoft/EGit/desktop-integration.json`. Она предотвращает повторное создание ярлыков. Чтобы включить интеграцию заново, выполните `install`. Само удаление пакета не меняет домашние каталоги. Автозапуска EGit при входе в систему нет.
