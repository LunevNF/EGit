[English](#english) | [Русский](#russian)

<a id="english"></a>

# EGit for Linux

The portable archive and the `mysoft-egit` package for Debian 12 amd64 contain the same executables. Developer builds are unsigned. Install only from a trusted source.

## Install on Debian

In the build directory, substitute your package filename and inspect its contents and dependencies before changing the system.

~~~sh
deb=./mysoft-egit_0.1.0_amd64.deb
dpkg-deb --info "$deb"
dpkg-deb --contents "$deb"
apt-get --simulate install "$deb"
~~~

To persist sessions, run a Secret Service provider such as GNOME Keyring on your user D-Bus session.

Run `sudo apt install "$deb"` for a system installation. Programs go in `/usr/bin`. The application menu gains EGit GUI and EGit TUI. The TUI launcher requires a terminal emulator. GUI file dialogs need a working desktop portal such as `xdg-desktop-portal-gtk`. You can also launch each program directly.

~~~sh
egit-gui "$HOME/src" --projects
egit-tui "$HOME/src"
egit scan "$HOME/src"
~~~

For a portable installation, extract the archive to a separate directory and prefix these commands with `./`. Git 2.28 or later must be available on PATH. The archive uses system libraries including GTK 3, WebKitGTK 4.1 and OpenSSL 3. Check dependencies for your build with `dpkg-deb -f "$deb" Depends`.

### Nautilus menu

The system package leaves user preferences untouched. As your own user, run `sh /usr/lib/mysoft-egit/nautilus.sh install` for the installed package or `sh ./nautilus.sh install` from the portable directory. Select a single local file or directory in Nautilus and open the Scripts submenu.

Before upgrading or uninstalling, run the same command with `remove` in place of `install`. Use `sudo apt remove mysoft-egit` to remove the package. Local repositories, Git preferences and the user cache remain on disk.

## Build on Debian 12

Install Rust, Git, `build-essential`, `pkg-config`, `libssl-dev`, `libdbus-1-dev`, `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`, `dpkg-dev` and `desktop-file-utils`. Run these commands from the repository root without sudo.

~~~sh
cargo test --workspace --locked --release
sh scripts/linux-deb.sh
~~~

The packaging script builds the portable archive through `scripts/package.sh`, detects ELF dependencies with `dpkg-shlibdeps`, validates both desktop entries with `desktop-file-validate` and creates a package with `dpkg-deb`. It extracts the package into a temporary directory to compare all three executables with their originals. To reuse a portable build of the same version, run `sh scripts/linux-deb.sh --from-portable`.

With Docker BuildKit, including Docker Desktop in Linux container mode, run this equivalent command from the repository root.

~~~sh
docker build --platform linux/amd64 -f scripts/linux.Dockerfile --output type=local,dest=dist .
~~~

Artifacts go in `dist`. The build neither installs EGit nor enables file manager integration. Before an authorized distribution through a package repository, replace the `example.invalid` maintainer address with a real contact, verify licensing and configure repository signing.

<a id="russian"></a>

# EGit для Linux

Для Debian 12 amd64 предусмотрены переносимый архив и пакет mysoft-egit. Оба варианта содержат одинаковые исполняемые файлы. Сборка для разработчиков не подписана. Не используйте пакет из недоверенного источника.

## Установка на Debian

Сначала проверьте пакет и список зависимостей без изменений системы. Выполняйте команды в каталоге со сборкой и укажите имя своего файла.

~~~sh
deb=./mysoft-egit_0.1.0_amd64.deb
dpkg-deb --info "$deb"
dpkg-deb --contents "$deb"
apt-get --simulate install "$deb"
~~~

Для сохранения сеансов в системном хранилище нужен сервис Secret Service в пользовательском сеансе D-Bus, например GNOME Keyring.

Для системной установки используют `sudo apt install "$deb"`. Программы размещаются в /usr/bin. В меню приложений появятся «EGit GUI» и «EGit TUI». Для запуска TUI из меню нужна установленная программа терминала. Для диалогов выбора файлов в графической оболочке нужен работающий портал рабочего стола, например xdg-desktop-portal-gtk. Команды доступны отдельно из терминала.

~~~sh
egit-gui "$HOME/src" --projects
egit-tui "$HOME/src"
egit scan "$HOME/src"
~~~

В архиве можно использовать те же команды с префиксом ./ после распаковки в отдельную папку. Git 2.28 или новее должен быть доступен через PATH. Архив использует динамические библиотеки системы, включая GTK 3, WebKitGTK 4.1 и OpenSSL 3. Список для конкретной сборки даёт `dpkg-deb -f "$deb" Depends`.

### Меню Nautilus

Системный пакет не изменяет настройки пользователей. Для подключения меню выполните от своего имени `sh /usr/lib/mysoft-egit/nautilus.sh install`. В переносимой версии используйте `sh ./nautilus.sh install` в папке программы. Пункты доступны в подменю сценариев Nautilus для одного локального файла или каталога.

Перед обновлением или удалением отключите меню той же командой с аргументом remove вместо install. Удаление установленного пакета выполняет `sudo apt remove mysoft-egit`. Рабочие копии, пользовательские настройки Git и локальный кэш остаются на диске.

## Как собрать

На Debian 12 нужны Rust, Git, build-essential, pkg-config, libssl-dev, libdbus-1-dev, libwebkit2gtk-4.1-dev, libayatana-appindicator3-dev, librsvg2-dev, patchelf, dpkg-dev и desktop-file-utils. Запускайте из корня проекта без sudo.

~~~sh
cargo test --workspace --locked --release
sh scripts/linux-deb.sh
~~~

Скрипт собирает переносимый архив через scripts/package.sh, вычисляет зависимости ELF через dpkg-shlibdeps, проверяет оба ярлыка с desktop-file-validate и формирует пакет через dpkg-deb. После распаковки во временный каталог он сравнивает три программы с исходными бинарными файлами. Повторно упаковать уже собранные файлы этой же версии можно через `sh scripts/linux-deb.sh --from-portable`.

В Docker с BuildKit, включая Docker Desktop в режиме Linux-контейнеров, эквивалентная команда из корня проекта выглядит так.

~~~sh
docker build --platform linux/amd64 -f scripts/linux.Dockerfile --output type=local,dest=dist .
~~~

Результаты находятся в dist. Сборка не устанавливает EGit и не активирует интеграцию файлового менеджера. Для распространения пакета через репозиторий дистрибутива задайте реальный контакт сопровождающего вместо служебного адреса example.invalid, оформите лицензию и подпись репозитория.
