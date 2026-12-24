[CmdletBinding(SupportsShouldProcess=$true)]
param([switch]$Remove, [string]$Bin = $PSScriptRoot)
$ErrorActionPreference = 'Stop'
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
          @('00','Открыть в EGit', $gui, '--open'),
          @('01','Изменения', $gui, '--changes'),
          @('02','История и сравнение', $gui, '--history'),
          @('03','Открыть в терминале', $tui, ''),
          @('04','Граф в терминале', $tui, '--history'),
          @('11','Разово в GUI', $gui, '--gui'),
          @('12','Разово в консоли EGit', $gui, '--console')
        )
        if ($kind -ne '*') {
            $items += @(
              @('05','Найти вложенные репозитории', $gui, '--projects'),
              @('10','Только проекты с правками...', $gui, '--dirty'),
              @('06','Создать репозиторий...', $gui, '--new')
            )
        }
        if ($kind -eq '*') {
            $items += ,@('08','Сравнить с HEAD', $gui, '--head')
            $items += ,@('09','Добавить в индекс...', $gui, '--stage')
            $items += ,@('10','Убрать из индекса...', $gui, '--unstage')
            $items += ,@('07','Авторы строк (blame)', $gui, '--blame')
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
