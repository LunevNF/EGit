[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$Remove, [string]$Bin = $PSScriptRoot)
$ErrorActionPreference = 'Stop'
$languages = @('en','ru','zh','de','fr','ar','es')
$language = (Get-UICulture).TwoLetterISOLanguageName
$preference = Join-Path $env:APPDATA 'MySoft\EGit\language'
try {
    if ([IO.File]::Exists($preference) -and ([IO.FileInfo]$preference).Length -le 64) {
        $saved = [IO.File]::ReadAllText($preference).Trim()
        if ($saved -cin $languages) { $language = $saved }
    }
} catch { Write-Verbose 'Using the system UI language because the EGit preference was unavailable.' }
$column = [Math]::Max(0, [Array]::IndexOf($languages, $language))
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
MarkRoot|Set as project root|Сделать корнем проекта|设为项目根目录|Als Projektstamm festlegen|Définir comme racine du projet|تعيين كمجلد جذر المشروع|Marcar como raíz del proyecto
UnmarkRoot|Remove project root mark|Снять метку корня проекта|取消项目根目录标记|Projektstamm-Markierung entfernen|Retirer le marquage de racine du projet|إزالة علامة جذر المشروع|Quitar la marca de raíz del proyecto
ToggleRoot|Toggle project root mark|Переключить метку корня проекта|切换项目根目录标记|Projektstamm-Markierung umschalten|Basculer le marquage de racine du projet|تبديل علامة جذر المشروع|Alternar la marca de raíz del proyecto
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
$icons = @{}
if (!$Remove) {
    foreach ($name in $labels.Keys) {
        $iconName = if ($name -in 'MarkRoot','UnmarkRoot','ToggleRoot') { 'Projects' } else { $name }
        $icon = Join-Path $Bin "menu-icons\$iconName.ico"
        if (!(Test-Path -LiteralPath $icon -PathType Leaf)) { throw "Missing $icon" }
        $icons[$name] = $icon
    }
}
$refresh = $false
foreach ($kind in @('*','Directory','Directory\Background')) {
    $root = "Software\Classes\$kind\shell\MySoft.EGit"
    $argument = if ($kind -eq 'Directory\Background') { '%V' } else { '%1' }
    if ($Remove) {
        $owner = [Microsoft.Win32.Registry]::GetValue("HKEY_CURRENT_USER\$root", 'Icon', '')
        if ($owner -eq $gui -and $PSCmdlet.ShouldProcess($root, 'Remove EGit menu')) {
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
          @('00','Open', $gui, '--open'),
          @('01','Changes', $gui, '--changes'),
          @('02','History', $gui, '--history'),
          @('03','Terminal', $tui, ''),
          @('04','Graph', $tui, '--history'),
          @('11','Gui', $gui, '--gui'),
          @('12','Console', $gui, '--console')
        )
        if ($kind -ne '*') {
            $items += @(
              @('05','Projects', $gui, '--projects'),
              @('10','Dirty', $gui, '--dirty'),
              @('06','New', $gui, '--new')
            )
            if ($kind -eq 'Directory') {
                $items += ,@('13','MarkRoot', $gui, '--mark-root')
                $items += ,@('14','UnmarkRoot', $gui, '--unmark-root')
            } else {
                # Explorer cannot evaluate item filters on the folder background.
                $items += ,@('13','ToggleRoot', $gui, '--toggle-root')
            }
            $refresh = $true
        }
        if ($kind -eq '*') {
            $items += ,@('08','Head', $gui, '--head')
            $items += ,@('09','Stage', $gui, '--stage')
            $items += ,@('10','Unstage', $gui, '--unstage')
            $items += ,@('07','Blame', $gui, '--blame')
        }
        foreach ($item in $items) {
            $key = $menu.CreateSubKey("shell\$($item[0])")
            try {
                $key.SetValue('', $labels[$item[1]])
                $key.SetValue('Icon', $icons[$item[1]])
                if ($item[0] -eq '14') { $key.SetValue('AppliesTo', 'System.ItemPathDisplay:=""') }
                if ($item[0] -in '03','05','07','09','11','13','14') {
                    $key.SetValue('CommandFlags', 0x20, [Microsoft.Win32.RegistryValueKind]::DWord)
                }
                $cmd = $key.CreateSubKey('command')
                try { $cmd.SetValue('', ('"{0}" "{1}" {2}' -f $item[2],$argument,$item[3])) }
                finally { $cmd.Dispose() }
            } finally { $key.Dispose() }
        }
    } finally { $menu.Dispose() }
}
if ($refresh) {
    $process = Start-Process -FilePath $gui -ArgumentList '--refresh-menu' -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode) { throw "EGit menu refresh failed with exit code $($process.ExitCode)" }
}
