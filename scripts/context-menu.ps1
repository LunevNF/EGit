[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$Remove, [string]$Bin = $PSScriptRoot)
$ErrorActionPreference = 'Stop'
$language = 'en'
$preference = Join-Path $env:APPDATA 'MySoft\EGit\language'
try {
    if ([IO.File]::Exists($preference) -and ([IO.FileInfo]$preference).Length -le 64) {
        $language = [IO.File]::ReadAllText($preference).Trim()
    }
} catch { $language = 'en' }
$column = [Math]::Max(0, [Array]::IndexOf(@('en','ru','zh','de','fr','ar','es'), $language))
# installer.nsi reads the same command names at compile time.
$labels = @{}
$translations = @'
Open|Open in EGit|Открыть в EGit|用 EGit 打开|In EGit öffnen|Ouvrir dans EGit|فتح في EGit|Abrir en EGit
Changes|Changes|Изменения|更改|Änderungen|Modifications|التغييرات|Cambios
History|History and comparison|История и сравнение|历史与比较|Verlauf und Vergleich|Historique et comparaison|السجل والمقارنة|Historial y comparación
Terminal|Open in terminal|Открыть в терминале|在终端打开|Im Terminal öffnen|Ouvrir dans le terminal|فتح في الطرفية|Abrir en terminal
Graph|Graph in terminal|Граф в терминале|终端提交图|Graph im Terminal|Graphe dans le terminal|الرسم في الطرفية|Grafo en terminal
Gui|Use GUI once|Разово в GUI|本次使用图形界面|Einmal in der GUI|Interface graphique cette fois|واجهة رسومية لمرة واحدة|Usar GUI esta vez
Console|Use EGit console once|Разово в консоли EGit|本次使用 EGit 控制台|Einmal in der EGit-Konsole|Console EGit cette fois|وحدة تحكم EGit لمرة واحدة|Usar consola EGit esta vez
Projects|Find nested repositories|Найти вложенные репозитории|查找嵌套仓库|Untergeordnete Repositorys suchen|Chercher les dépôts imbriqués|البحث عن مستودعات متداخلة|Buscar repositorios anidados
Dirty|Projects with changes only...|Только проекты с правками...|仅显示有更改的项目...|Nur Projekte mit Änderungen...|Projets modifiés uniquement...|المشاريع المعدلة فقط...|Solo proyectos con cambios...
New|Create repository...|Создать репозиторий...|创建仓库...|Repository erstellen...|Créer un dépôt...|إنشاء مستودع...|Crear repositorio...
Head|Compare with HEAD|Сравнить с HEAD|与 HEAD 比较|Mit HEAD vergleichen|Comparer avec HEAD|مقارنة مع HEAD|Comparar con HEAD
Stage|Stage file...|Добавить в индекс...|暂存文件...|Datei vormerken...|Indexer le fichier...|إضافة إلى الفهرس...|Preparar archivo...
Unstage|Unstage file...|Убрать из индекса...|取消暂存...|Vormerkung aufheben...|Désindexer le fichier...|إزالة من الفهرس...|Retirar del índice...
Blame|Line authors (blame)|Авторы строк (blame)|逐行作者 (blame)|Zeilenautoren (blame)|Auteurs des lignes (blame)|مؤلفو الأسطر (blame)|Autores por línea (blame)
'@
foreach ($row in $translations.Split("`n")) {
    $id, $values = $row.Trim().Split('|')
    $labels[$id] = $values[$column]
}
$classes = [Microsoft.Win32.Registry]::CurrentUser
$gui = Join-Path $Bin 'egit-gui.exe'
$tui = Join-Path $Bin 'egit-tui.exe'
if (!$Remove -and (!(Test-Path -LiteralPath $gui) -or !(Test-Path -LiteralPath $tui))) {
    throw 'Select the folder with egit-gui.exe and egit-tui.exe via -Bin'
}
foreach ($kind in @('*','Directory','Directory\Background')) {
    $root = "Software\Classes\$kind\shell\MySoft.EGit"
    $argument = if ($kind -eq 'Directory\Background') { '%V' } else { '%1' }
    if ($Remove) {
        if ($PSCmdlet.ShouldProcess($root, 'Remove EGit menu')) {
            $classes.DeleteSubKeyTree($root, $false)
        }
        continue
    }
    if (!$PSCmdlet.ShouldProcess($root, 'Register EGit menu')) { continue }
    $menu = $classes.CreateSubKey($root)
    try {
        $menu.SetValue('MUIVerb','EGit')
        $menu.SetValue('Icon',$gui)
        $menu.SetValue('SubCommands','')
        $items = @(
          @('00',$labels.Open, $gui, '--open'),
          @('01',$labels.Changes, $gui, '--changes'),
          @('02',$labels.History, $gui, '--history'),
          @('03',$labels.Terminal, $tui, ''),
          @('04',$labels.Graph, $tui, '--history'),
          @('11',$labels.Gui, $gui, '--gui'),
          @('12',$labels.Console, $gui, '--console')
        )
        if ($kind -ne '*') {
            $items += @(
              @('05',$labels.Projects, $gui, '--projects'),
              @('10',$labels.Dirty, $gui, '--dirty'),
              @('06',$labels.New, $gui, '--new')
            )
        }
        if ($kind -eq '*') {
            $items += ,@('08',$labels.Head, $gui, '--head')
            $items += ,@('09',$labels.Stage, $gui, '--stage')
            $items += ,@('10',$labels.Unstage, $gui, '--unstage')
            $items += ,@('07',$labels.Blame, $gui, '--blame')
        }
        foreach ($item in $items) {
            $key = $menu.CreateSubKey("shell\$($item[0])")
            try {
                $key.SetValue('', $item[1])
                $key.SetValue('Icon', $item[2])
                $cmd = $key.CreateSubKey('command')
                try { $cmd.SetValue('', ('"{0}" "{1}" {2}' -f $item[2],$argument,$item[3])) }
                finally { $cmd.Dispose() }
            } finally { $key.Dispose() }
        }
    } finally { $menu.Dispose() }
}
