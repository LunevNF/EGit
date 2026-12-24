#!/bin/sh
# Automator: Run Shell Script, pass input as arguments.
set -eu
[ "$#" -eq 2 ] || { echo 'Выберите один файл или папку' >&2; exit 1; }
bin=$(CDPATH='' cd -P "$(dirname "$0")" && pwd)
path=$2
case "$path" in /*) ;; *) exit 1 ;; esac
[ -d "$path" ] || [ -f "$path" ] || exit 1
case "$1" in
    --new|--projects|--dirty) [ -d "$path" ] || { echo 'Выберите папку' >&2; exit 1; } ;;
    --stage|--unstage|--head|--blame) [ -f "$path" ] || { echo 'Выберите файл' >&2; exit 1; } ;;
    --changes|--history|--open|--gui|--console) ;;
    --tui|--graph)
        exec /usr/bin/osascript - "$bin/egit-tui" "$path" "$1" <<'APPLESCRIPT'
on run argv
    set cmd to (quoted form of (item 1 of argv)) & " " & (quoted form of (item 2 of argv))
    if (item 3 of argv) is "--graph" then set cmd to cmd & " --history"
    tell application "Terminal"
        activate
        do script cmd
    end tell
end run
APPLESCRIPT
        ;;
    *) exit 1 ;;
esac
nohup "$bin/egit-gui" "$path" "$1" </dev/null >/dev/null 2>&1 &
