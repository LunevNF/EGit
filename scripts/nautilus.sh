#!/bin/sh
# Copy this dispatcher under each menu label. The hidden file contains data,
# never shell syntax. No file name is evaluated by an interpreter.
set -eu
# Command names remain tied to the language used at registration.
translate() {
    case "$language" in
      ru) label=$2 ;; zh) label=$3 ;; de) label=$4 ;;
      fr) label=$5 ;; ar) label=$6 ;; es) label=$7 ;;
      *) label=$1 ;;
    esac
}
fail() {
    translate "$@"
    set -- "$label"
    if command -v notify-send >/dev/null 2>&1; then notify-send EGit "$1"; fi
    echo "$1" >&2
    exit 1
}

folder=$(CDPATH='' cd -P "$(dirname "$0")" && pwd)
case ${XDG_CONFIG_HOME:-} in
  /*) config=$XDG_CONFIG_HOME ;;
  *) config=$HOME/.config ;;
esac
language=en
preference=$config/MySoft/EGit/language
if [ -f "$preference" ] && [ -r "$preference" ]; then
    language=$(head -c 65 "$preference" | tr -d '\r')
fi
case "$language" in en|ru|zh|de|fr|ar|es) ;; *) language=en ;; esac
if [ "$(basename "$0")" = nautilus.sh ]; then
    menu="${XDG_DATA_HOME:-$HOME/.local/share}/nautilus/scripts/EGit"
    case "$menu" in /*) ;; *) fail 'Use an absolute XDG_DATA_HOME path' 'Нужен абсолютный путь XDG_DATA_HOME' 'XDG_DATA_HOME 必须为绝对路径' 'Absoluten Pfad für XDG_DATA_HOME verwenden' 'Utilisez un chemin absolu pour XDG_DATA_HOME' 'استخدم مسارا مطلقا لـ XDG_DATA_HOME' 'Usa una ruta absoluta para XDG_DATA_HOME' ;; esac
    mode=${1:-}
    if [ "$mode" = remove ] && [ -f "$menu/.language" ]; then
        IFS= read -r language < "$menu/.language"
    fi
else
    IFS= read -r language < "$folder/.language" || exit 1
fi

translate 'Open in EGit' 'Открыть в EGit' '用 EGit 打开' 'In EGit öffnen' 'Ouvrir dans EGit' 'فتح في EGit' 'Abrir en EGit'
open=$label
translate 'Changes' 'Изменения' '更改' 'Änderungen' 'Modifications' 'التغييرات' 'Cambios'
changes=$label
translate 'History and comparison' 'История и сравнение' '历史与比较' 'Verlauf und Vergleich' 'Historique et comparaison' 'السجل والمقارنة' 'Historial y comparación'
history=$label
translate 'Open in terminal' 'Открыть в терминале' '在终端打开' 'Im Terminal öffnen' 'Ouvrir dans le terminal' 'فتح في الطرفية' 'Abrir en terminal'
terminal=$label
translate 'Graph in terminal' 'Граф в терминале' '终端提交图' 'Graph im Terminal' 'Graphe dans le terminal' 'الرسم في الطرفية' 'Grafo en terminal'
graph=$label
translate 'Use GUI once' 'Разово в GUI' '本次使用图形界面' 'Einmal in der GUI' 'Interface graphique cette fois' 'واجهة رسومية لمرة واحدة' 'Usar GUI esta vez'
gui=$label
translate 'Use EGit console once' 'Разово в консоли EGit' '本次使用 EGit 控制台' 'Einmal in der EGit-Konsole' 'Console EGit cette fois' 'وحدة تحكم EGit لمرة واحدة' 'Usar consola EGit esta vez'
console=$label
translate 'Find nested repositories' 'Найти вложенные репозитории' '查找嵌套仓库' 'Untergeordnete Repositorys suchen' 'Chercher les dépôts imbriqués' 'البحث عن مستودعات متداخلة' 'Buscar repositorios anidados'
projects=$label
translate 'Projects with changes only...' 'Только проекты с правками...' '仅显示有更改的项目...' 'Nur Projekte mit Änderungen...' 'Projets modifiés uniquement...' 'المشاريع المعدلة فقط...' 'Solo proyectos con cambios...'
dirty=$label
translate 'Create repository...' 'Создать репозиторий...' '创建仓库...' 'Repository erstellen...' 'Créer un dépôt...' 'إنشاء مستودع...' 'Crear repositorio...'
new=$label
translate 'Compare with HEAD' 'Сравнить с HEAD' '与 HEAD 比较' 'Mit HEAD vergleichen' 'Comparer avec HEAD' 'مقارنة مع HEAD' 'Comparar con HEAD'
head=$label
translate 'Stage file...' 'Добавить в индекс...' '暂存文件...' 'Datei vormerken...' 'Indexer le fichier...' 'إضافة إلى الفهرس...' 'Preparar archivo...'
stage=$label
translate 'Unstage file...' 'Убрать из индекса...' '取消暂存...' 'Vormerkung aufheben...' 'Désindexer le fichier...' 'إزالة من الفهرس...' 'Retirar del índice...'
unstage=$label
translate 'Line authors (blame)' 'Авторы строк (blame)' '逐行作者 (blame)' 'Zeilenautoren (blame)' 'Auteurs des lignes (blame)' 'مؤلفو الأسطر (blame)' 'Autores por línea (blame)'
blame=$label

if [ "$(basename "$0")" = nautilus.sh ]; then
    set -- "$open" "$changes" "$history" "$terminal" "$graph" "$gui" "$console" \
        "$projects" "$dirty" "$new" "$head" "$stage" "$unstage" "$blame"
    case "$mode" in
      install)
        [ -x "$folder/egit-gui" ] && [ -x "$folder/egit-tui" ] || fail 'Extract the entire archive' 'Распакуйте архив целиком' '请完整解压压缩包' 'Archiv vollständig entpacken' 'Extrayez toute l’archive' 'فك الأرشيف بالكامل' 'Extrae todo el archivo'
        umask 077
        mkdir -p "$(dirname "$menu")"
        mkdir "$menu" || fail 'EGit folder exists. Check it before installation.' 'Папка EGit уже существует. Проверьте её перед установкой.' 'EGit 文件夹已存在，请在安装前检查。' 'EGit-Ordner vorhanden. Vor Installation prüfen.' 'Dossier EGit existant. Vérifiez-le avant installation.' 'مجلد EGit موجود. تحقّق منه قبل التثبيت.' 'Ya existe la carpeta EGit. Revísala antes de instalar.'
        printf '%s\n' "$folder" > "$menu/.location"
        printf '%s\n' "$language" > "$menu/.language"
        for label do install -m 755 "$0" "$menu/$label"; done
        ;;
      remove)
        [ ! -L "$menu" ] && [ -f "$menu/.location" ] && [ "$(cat "$menu/.location")" = "$folder" ] ||
            fail 'Menu not installed from this folder' 'Меню создано из другой папки или не установлено' '菜单未从此文件夹安装' 'Menü nicht aus diesem Ordner installiert' 'Menu non installé depuis ce dossier' 'لم يتم تثبيت القائمة من هذا المجلد' 'El menú no se instaló desde esta carpeta'
        for label do
            cmp -s "$0" "$menu/$label" || fail 'Scripts changed. Removal cancelled.' 'Сценарии изменены. Удаление отменено.' '脚本已修改，取消移除。' 'Skripte geändert. Entfernen abgebrochen.' 'Scripts modifiés. Suppression annulée.' 'تغيرت البرامج النصية. ألغيت الإزالة.' 'Scripts modificados. Eliminación cancelada.'
        done
        for label do rm -- "$menu/$label"; done
        rm -- "$menu/.location" "$menu/.language"
        rmdir "$menu"
        ;;
      *) fail 'Use sh nautilus.sh install or sh nautilus.sh remove' 'Используйте sh nautilus.sh install или sh nautilus.sh remove' '使用 sh nautilus.sh install 或 sh nautilus.sh remove' 'sh nautilus.sh install oder sh nautilus.sh remove verwenden' 'Utilisez sh nautilus.sh install ou sh nautilus.sh remove' 'استخدم sh nautilus.sh install أو sh nautilus.sh remove' 'Usa sh nautilus.sh install o sh nautilus.sh remove' ;;
    esac
    exit 0
fi

[ "$#" -eq 1 ] || fail 'Select one local file or folder' 'Выберите один локальный файл или папку' '选择一个本地文件或文件夹' 'Eine lokale Datei oder einen Ordner wählen' 'Choisissez un fichier ou dossier local' 'اختر ملفا محليا أو مجلدا واحدا' 'Selecciona un archivo o carpeta local'
case "$1" in /*) path=$1 ;; *) path="$PWD/$1" ;; esac
[ -d "$path" ] || [ -f "$path" ] || fail 'File or folder unavailable' 'Файл или папка недоступны' '文件或文件夹不可用' 'Datei oder Ordner nicht verfügbar' 'Fichier ou dossier indisponible' 'الملف أو المجلد غير متاح' 'Archivo o carpeta no disponible'
IFS= read -r bin < "$folder/.location" || fail 'Reinstall the menu' 'Установите меню заново' '请重新安装菜单' 'Menü neu installieren' 'Réinstallez le menu' 'أعد تثبيت القائمة' 'Reinstala el menú'
case "$bin" in /*) ;; *) fail 'Invalid EGit path' 'Неверный путь к EGit' 'EGit 路径无效' 'Ungültiger EGit-Pfad' 'Chemin EGit incorrect' 'مسار EGit غير صالح' 'Ruta de EGit no válida' ;; esac
case "$(basename "$0")" in
  "$open") flag=--open ;;
  "$gui") flag=--gui ;;
  "$console") flag=--console ;;
  "$stage") flag=--stage ;;
  "$unstage") flag=--unstage ;;
  "$head") flag=--head ;;
  "$blame") flag=--blame ;;
  "$dirty") flag=--dirty ;;
  "$changes") flag=--changes ;;
  "$history") flag=--history ;;
  "$projects") flag=--projects ;;
  "$new") flag=--new ;;
  "$terminal"|"$graph")
    set -- "$bin/egit-tui" "$path"
    if [ "$(basename "$0")" = "$graph" ]; then set -- "$@" --history; fi
    if command -v gnome-terminal >/dev/null 2>&1; then exec gnome-terminal -- "$@"; fi
    if command -v x-terminal-emulator >/dev/null 2>&1; then exec x-terminal-emulator -e "$@"; fi
    fail 'Install gnome-terminal or x-terminal-emulator' 'Установите gnome-terminal или x-terminal-emulator' '请安装 gnome-terminal 或 x-terminal-emulator' 'gnome-terminal oder x-terminal-emulator installieren' 'Installez gnome-terminal ou x-terminal-emulator' 'ثبّت gnome-terminal أو x-terminal-emulator' 'Instala gnome-terminal o x-terminal-emulator'
    ;;
  *) fail 'Unknown menu item' 'Неизвестный пункт меню' '未知菜单项' 'Unbekannter Menüpunkt' 'Commande inconnue' 'عنصر قائمة غير معروف' 'Elemento de menú desconocido' ;;
esac
case "$flag" in
  --new|--projects|--dirty) [ -d "$path" ] || fail 'Select a folder for this action' 'Для этого действия выберите папку' '请为该操作选择文件夹' 'Ordner für diese Aktion wählen' 'Choisissez un dossier pour cette action' 'اختر مجلدا لهذا الإجراء' 'Selecciona una carpeta para esta acción' ;;
  --stage|--unstage|--head|--blame) [ -f "$path" ] || fail 'Select a file for this action' 'Для этого действия выберите файл' '请为该操作选择文件' 'Datei für diese Aktion wählen' 'Choisissez un fichier pour cette action' 'اختر ملفا لهذا الإجراء' 'Selecciona un archivo para esta acción' ;;
esac
exec "$bin/egit-gui" "$path" "$flag"
