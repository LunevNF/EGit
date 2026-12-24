#!/bin/sh
# Copy this dispatcher under each menu label. The hidden file contains data,
# never shell syntax. No file name is evaluated by an interpreter.
set -eu
fail() {
    if command -v notify-send >/dev/null 2>&1; then notify-send EGit "$1"; fi
    echo "$1" >&2
    exit 1
}

folder=$(CDPATH='' cd -P "$(dirname "$0")" && pwd)
if [ "$(basename "$0")" = nautilus.sh ]; then
    menu="${XDG_DATA_HOME:-$HOME/.local/share}/nautilus/scripts/EGit"
    case "$menu" in /*) ;; *) fail 'Нужен абсолютный путь XDG_DATA_HOME' ;; esac
    mode=${1:-}
    set -- 'Открыть в EGit' 'Разово в GUI' 'Разово в консоли EGit' \
        'Сравнить с HEAD' 'Добавить в индекс...' 'Убрать из индекса...' 'Авторы строк' 'Только проекты с правками...' \
        'Изменения' 'История и сравнение' 'Открыть в терминале' \
        'Граф в терминале' 'Найти вложенные репозитории' 'Создать репозиторий...'
    case "$mode" in
      install)
        [ -x "$folder/egit-gui" ] && [ -x "$folder/egit-tui" ] || fail 'Распакуйте архив целиком'
        umask 077
        mkdir -p "$(dirname "$menu")"
        mkdir "$menu" || fail 'Папка EGit уже существует. Проверьте её перед установкой.'
        printf '%s\n' "$folder" > "$menu/.location"
        for label do install -m 755 "$0" "$menu/$label"; done
        ;;
      remove)
        [ ! -L "$menu" ] && [ -f "$menu/.location" ] && [ "$(cat "$menu/.location")" = "$folder" ] ||
            fail 'Меню создано из другой папки или не установлено'
        for label do
            cmp -s "$0" "$menu/$label" || fail 'Сценарии изменены. Удаление отменено.'
        done
        for label do rm -- "$menu/$label"; done
        rm -- "$menu/.location"
        rmdir "$menu"
        ;;
      *) fail 'Используйте sh nautilus.sh install или sh nautilus.sh remove' ;;
    esac
    exit 0
fi

[ "$#" -eq 1 ] || fail 'Выберите один локальный файл или папку'
case "$1" in /*) path=$1 ;; *) path="$PWD/$1" ;; esac
[ -d "$path" ] || [ -f "$path" ] || fail 'Файл или папка недоступны'
IFS= read -r bin < "$folder/.location" || fail 'Установите меню заново'
case "$bin" in /*) ;; *) fail 'Неверный путь к EGit' ;; esac
case "$(basename "$0")" in
  'Открыть в EGit') flag=--open ;;
  'Разово в GUI') flag=--gui ;;
  'Разово в консоли EGit') flag=--console ;;
  'Добавить в индекс...') flag=--stage ;;
  'Убрать из индекса...') flag=--unstage ;;
  'Сравнить с HEAD') flag=--head ;;
  'Авторы строк') flag=--blame ;;
  'Только проекты с правками...') flag=--dirty ;;
  'Изменения') flag=--changes ;;
  'История и сравнение') flag=--history ;;
  'Найти вложенные репозитории') flag=--projects ;;
  'Создать репозиторий...') flag=--new ;;
  'Открыть в терминале'|'Граф в терминале')
    set -- "$bin/egit-tui" "$path"
    if [ "$(basename "$0")" = 'Граф в терминале' ]; then set -- "$@" --history; fi
    if command -v gnome-terminal >/dev/null 2>&1; then exec gnome-terminal -- "$@"; fi
    if command -v x-terminal-emulator >/dev/null 2>&1; then exec x-terminal-emulator -e "$@"; fi
    fail 'Установите gnome-terminal или x-terminal-emulator'
    ;;
  *) fail 'Неизвестный пункт меню' ;;
esac
case "$flag" in
  --new|--projects|--dirty) [ -d "$path" ] || fail 'Для этого действия выберите папку' ;;
  --stage|--unstage|--head|--blame) [ -f "$path" ] || fail 'Для этого действия выберите файл' ;;
esac
exec "$bin/egit-gui" "$path" "$flag"
