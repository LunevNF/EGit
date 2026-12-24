# Only run on a disposable Windows runner with a clean user profile.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$homeDir = Join-Path $env:LOCALAPPDATA 'Programs\EGit'
$legacyDir = Join-Path $env:LOCALAPPDATA 'Programs\MySoft\EGit'
$registration = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\MySoft.EGit'
$programs = [Environment]::GetFolderPath('Programs')
$desktop = [Environment]::GetFolderPath('DesktopDirectory')
$shortcuts = Join-Path $programs 'EGit'
$legacy = Join-Path $programs 'MySoft EGit'
$link = Join-Path $desktop 'EGit.lnk'
$oldLink = Join-Path $desktop 'MySoft EGit.lnk'
$menus = @('*', 'Directory', 'Directory\Background')
$settings = 'HKCU:\Software\MySoft\EGit\Setup'
if ($env:EGIT_RUNNER -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Requires a disposable GitHub Windows runner'
}
$languageFile = Join-Path $env:APPDATA 'MySoft\EGit\language'
$explorerFile = Join-Path $env:APPDATA 'MySoft\EGit\project-explorer.json'
$explorerLock = Join-Path $env:APPDATA 'MySoft\EGit\project-explorer.lock'
$paths = @($languageFile, $explorerFile, $explorerLock, $homeDir, $legacyDir, $registration, $shortcuts, $legacy, $settings, $link, $oldLink)
$paths += $menus | ForEach-Object { "HKCU:\Software\Classes\$_\shell\MySoft.EGit" }
foreach ($path in $paths) {
    if (Test-Path -LiteralPath $path) { throw "Existing EGit installation at $path" }
}
function Invoke-Setup([string]$File) {
    $process = Start-Process -FilePath $File -ArgumentList '/S' -Wait -PassThru -WindowStyle Hidden
    if ($process.ExitCode) { throw "Setup failed with exit code $($process.ExitCode)" }
}
$installer = (Get-Item dist/*setup.exe).FullName
function Assert-Menu([bool]$Enabled) {
    foreach ($kind in $menus) {
        $base = "Software\Classes\$kind\shell\MySoft.EGit"
        $root = "HKEY_CURRENT_USER\$base\shell"
        if (!$Enabled) {
            if (Test-Path -LiteralPath "HKCU:\$base") { throw "Unexpected menu $kind" }
            continue
        }
        $arg = if ($kind -eq 'Directory\Background') { '%V' } else { '%1' }
        $actions = @{
            '00'=@('Open','--open'); '01'=@('Changes','--changes'); '02'=@('History','--history')
            '03'=@('Terminal',''); '04'=@('Graph','--history')
            '11'=@('Gui','--gui'); '12'=@('Console','--console')
        }
        if ($kind -eq '*') {
            foreach ($id in '13','14') {
                if (Test-Path -LiteralPath "HKCU:\$base\shell\$id") { throw "Root action $id registered for files" }
            }
            $actions += @{
                '07'=@('Blame','--blame'); '08'=@('Head','--head')
                '09'=@('Stage','--stage'); '10'=@('Unstage','--unstage')
            }
        } else {
            $actions += @{
                '05'=@('Projects','--projects'); '06'=@('New','--new'); '10'=@('Dirty','--dirty')
            }
            if ($kind -eq 'Directory') {
                $actions += @{'13'=@('Projects','--mark-root'); '14'=@('Projects','--unmark-root')}
            } else {
                $actions['13'] = @('Projects','--toggle-root')
                if (Test-Path -LiteralPath "HKCU:\$base\shell\14") { throw 'Duplicate root action on background' }
            }
        }
        foreach ($id in $actions.Keys) {
            $icon, $flag = $actions[$id]
            $exe = if ($id -in '03','04') { 'egit-tui' } else { 'egit-gui' }
            $actual = [Microsoft.Win32.Registry]::GetValue("$root\$id\command", '', '')
            $wanted = '"{0}\{1}.exe" "{2}" {3}' -f $homeDir, $exe, $arg, $flag
            if (!$actual -or $actual.TrimEnd() -ne $wanted.TrimEnd()) { throw "Incorrect command $kind $id" }
            if ([Microsoft.Win32.Registry]::GetValue("$root\$id", 'Icon', '') -ne "$homeDir\menu-icons\$icon.ico") {
                throw "Incorrect icon $kind $id"
            }
            $separator = if ($id -in '03','05','07','09','11','13','14') { 0x20 } else { 0 }
            if ([Microsoft.Win32.Registry]::GetValue("$root\$id", 'CommandFlags', 0) -ne $separator) {
                throw "Incorrect separator $kind $id"
            }
        }
    }
}
function Assert-MenuLabels([int]$Column) {
    foreach ($kind in $menus) {
        $commands = @{'00'='Open'}
        if ($kind -eq 'Directory') { $commands += @{'13'='MarkRoot'; '14'='UnmarkRoot'} }
        if ($kind -eq 'Directory\Background') { $commands['13'] = 'ToggleRoot' }
        foreach ($id in $commands.Keys) {
            $key = "HKEY_CURRENT_USER\Software\Classes\$kind\shell\MySoft.EGit\shell\$id"
            $expected = $labels[$commands[$id]][1 + $Column]
            if (!$expected -or [Microsoft.Win32.Registry]::GetValue($key, '', '') -cne $expected) {
                throw "Unexpected Explorer language in $kind $id, expected $expected"
            }
        }
    }
}
function Assert-RootMenu([string]$Folder) {
    $match = 'System.ItemPathDisplay:="' + $Folder + '"'
    $exclude = if ($Folder) { "NOT ($match)" } else { '' }
    $base = 'HKEY_CURRENT_USER\Software\Classes\Directory'
    $key = "$base\shell\MySoft.EGit\shell"
    if ([Microsoft.Win32.Registry]::GetValue("$key\13", 'AppliesTo', '') -ne $exclude -or
        [Microsoft.Win32.Registry]::GetValue("$key\14", 'AppliesTo', '') -ne $match) {
        throw "Incorrect root filters for $Folder"
    }
    if ([Microsoft.Win32.Registry]::GetValue("$base\Background\shell\MySoft.EGit\shell\13", 'AppliesTo', '')) {
        throw 'Background action must not use item filters'
    }
}
function Invoke-RootAction([string]$Folder, [string]$Flag, [bool]$Mark) {
    $arguments = '"{0}" {1}' -f $Folder,$flag
    $process = Start-Process -FilePath "$homeDir\egit-gui.exe" -ArgumentList $arguments -WindowStyle Hidden -PassThru
    if (!$process.WaitForExit(15000)) { $process.Kill(); throw "Timed out on $flag" }
    if ($process.ExitCode) { throw "Failed $flag with exit code $($process.ExitCode)" }
    $roots = (Get-Content -Raw -Encoding UTF8 -LiteralPath $explorerFile | ConvertFrom-Json).roots
    if ($null -eq $roots -or $roots.Count -ne [int]$Mark -or ($Mark -and $roots[0] -ne $Folder)) {
        throw "Unexpected project roots after $flag"
    }
    Assert-RootMenu $(if ($Mark) { $Folder } else { '' })
}
function Assert-Shortcuts {
    foreach ($name in @('EGit.lnk','EGit Terminal.lnk')) {
        Get-Item -LiteralPath (Join-Path $shortcuts $name)
    }
    Get-Item -LiteralPath $link
    if ((Test-Path -LiteralPath $oldLink) -or (Test-Path -LiteralPath $legacy)) {
        throw 'Legacy shortcuts were not migrated'
    }
}
function Assert-Icons {
    $icons = Get-ChildItem -LiteralPath "$homeDir\menu-icons" -File -Filter '*.ico'
    if ($icons.Count -ne 14 -or @($icons | Get-FileHash | Select-Object -ExpandProperty Hash -Unique).Count -ne 14) {
        throw 'Expected fourteen distinct installed icons'
    }
    $zip = [IO.Compression.ZipFile]::OpenRead((Get-Item 'dist/EGit-x86_64-pc-windows-msvc.zip').FullName)
    try {
        foreach ($binary in @('egit.exe','egit-tui.exe','egit-gui.exe')) {
            $stream = $zip.GetEntry($binary).Open()
            try { $hash = (Get-FileHash -InputStream $stream).Hash }
            finally { $stream.Dispose() }
            if ($hash -ne (Get-FileHash -LiteralPath "$homeDir\$binary").Hash) {
                throw "Portable and installed versions differ for $binary"
            }
        }
        foreach ($icon in $icons) {
            $entry = $zip.GetEntry("menu-icons/$($icon.Name)")
            $stream = $entry.Open()
            try { $hash = (Get-FileHash -InputStream $stream).Hash }
            finally { $stream.Dispose() }
            $original = (Get-FileHash -LiteralPath "scripts/menu-icons/$($icon.Name)").Hash
            if ($hash -ne $original -or (Get-FileHash -LiteralPath $icon.FullName).Hash -ne $original) {
                throw "Icon mismatch $($icon.Name)"
            }
        }
    } finally { $zip.Dispose() }
}

Invoke-Setup $installer
$names = @('en','ru','zh','de','fr','ar','es')
$menuSource = Get-Content -Encoding UTF8 "$homeDir\context-menu.ps1"
$labels = @{}
foreach ($command in 'Open','MarkRoot','UnmarkRoot','ToggleRoot') {
    $labels[$command] = ($menuSource | Where-Object { $_ -like "$command|*" }) -split '\|'
}
$osColumn = [Math]::Max(0, [Array]::IndexOf($names, (Get-UICulture).TwoLetterISOLanguageName))
Assert-MenuLabels $osColumn
Assert-RootMenu ''
$expected = $env:EGIT_RELEASE_VERSION
if ($expected -notmatch '^\d+\.\d+\.[1-9]\d*$' -or
    (Get-Content crates/gui/tauri.conf.json -Raw | ConvertFrom-Json).version -ne $expected -or
    (Get-ItemPropertyValue $registration DisplayVersion) -ne $expected) {
    throw "Expected release version $expected in Tauri and in the installed app"
}
foreach ($file in @($installer,"$homeDir\Uninstall.exe","$homeDir\egit.exe","$homeDir\egit-tui.exe","$homeDir\egit-gui.exe")) {
    $info = (Get-Item -LiteralPath $file).VersionInfo
    if ($info.FileVersion -ne $expected -or $info.ProductVersion -ne $expected) {
        throw "Expected $expected in $file, received $($info.FileVersion) and $($info.ProductVersion)"
    }
}
if ((Get-ItemPropertyValue $registration DisplayName) -ne 'EGit' -or
    (Get-ItemPropertyValue $registration InstallLocation) -ne $homeDir -or
    (Get-ItemPropertyValue $registration Publisher) -ne 'LunevNF' -or
    (Get-Item -LiteralPath $installer).VersionInfo.CompanyName -ne 'LunevNF') {
    throw 'Unexpected installer identity'
}
Assert-Menu $true
Assert-Icons
Assert-Shortcuts
Get-Item -LiteralPath "$homeDir\egit-gui.exe"
if ((Get-FileHash "$homeDir\THIRD_PARTY_NOTICES.txt").Hash -ne (Get-FileHash dist/THIRD_PARTY_NOTICES.txt).Hash) {
    throw 'Installed notices differ from the build'
}
$repo = Join-Path $env:RUNNER_TEMP 'EGit test repo'
git init -b main $repo
Set-Content -LiteralPath "$repo\example.txt" -Value 'test'
$status = & "$homeDir\egit.exe" status $repo
if ($status -notlike '*example.txt*') {
    throw 'Installed CLI did not detect the new file'
}
& "$homeDir\egit-tui.exe" --help
Invoke-RootAction $repo '--mark-root' $true
Invoke-RootAction $repo '--mark-root' $true
# Simulate the shortcut names used by older builds and verify migration.
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $languageFile) | Out-Null
# The installed client must relabel its registered menu without reinstalling.
foreach ($code in @('ru', 'en', 'auto')) {
    Set-Content -LiteralPath $languageFile -Value $code -Encoding Ascii
    & "$homeDir\egit-tui.exe" --snapshot $repo | Out-Null
    $col = if ($code -eq 'auto') { $osColumn } else { [Array]::IndexOf($names, $code) }
    Assert-MenuLabels $col
    Assert-RootMenu $repo
    Assert-Menu $true
}
foreach ($exe in @('egit','egit-tui','egit-gui')) {
    $version = (& "$homeDir\$exe.exe" --version | Out-String).Trim()
    if ($version -ne $expected) { throw "Expected $expected from $exe --version, received $version" }
    $info = (Get-Item -LiteralPath "$homeDir\$exe.exe").VersionInfo
    if ($info.CompanyName -ne 'LunevNF' -or $info.ProductName -ne 'EGit') {
        throw "Unexpected metadata for $exe"
    }
}
$manual = if ($osColumn -eq 6) { 0 } else { 6 }
Set-Content -LiteralPath $languageFile -Value $names[$manual] -Encoding Ascii
Move-Item -LiteralPath $link -Destination $oldLink
New-Item -Path $legacy -ItemType Directory
foreach ($name in @('EGit.lnk','EGit Terminal.lnk')) {
    Move-Item -LiteralPath (Join-Path $shortcuts $name) -Destination (Join-Path $legacy $name)
}
Invoke-Setup $installer
Assert-Shortcuts
Assert-Menu $true
Assert-MenuLabels $manual
Assert-RootMenu $repo
& "$homeDir\context-menu.ps1" -Remove
Assert-Menu $false
& "$homeDir\context-menu.ps1"
Assert-Menu $true

Assert-MenuLabels $manual
Assert-RootMenu $repo
Invoke-RootAction $repo '--unmark-root' $false
Invoke-RootAction $repo '--unmark-root' $false
Invoke-RootAction $repo '--toggle-root' $true
Invoke-RootAction $repo '--toggle-root' $false
Remove-Item -LiteralPath $explorerFile,$explorerLock
Set-Content -LiteralPath $languageFile -Value 'invalid' -Encoding Ascii
& "$homeDir\context-menu.ps1"
Assert-MenuLabels $osColumn

# Explicit preferences override first-install defaults.
Set-ItemProperty -LiteralPath $settings -Name Desktop -Value 0
Set-ItemProperty -LiteralPath $settings -Name Menu -Value 0
Invoke-Setup $installer
Assert-Menu $false
if (Test-Path -LiteralPath $link) { throw 'Desktop shortcut restored despite opt-out' }

# Re-enable both options with an unrelated shortcut already occupying the name.
$foreign = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$foreign.TargetPath = "$env:WINDIR\System32\notepad.exe"
$foreign.Save()
$hash = (Get-FileHash -LiteralPath $link).Hash
Set-ItemProperty -LiteralPath $settings -Name Desktop -Value 1
Set-ItemProperty -LiteralPath $settings -Name Menu -Value 1
Invoke-Setup $installer
Assert-Menu $true
Assert-MenuLabels $osColumn
Remove-Item -LiteralPath $languageFile
if ((Get-FileHash -LiteralPath $link).Hash -ne $hash) { throw 'Installer replaced a foreign shortcut' }
Invoke-Setup "$homeDir\Uninstall.exe"
if ((Get-FileHash -LiteralPath $link).Hash -ne $hash) { throw 'Uninstaller changed a foreign shortcut' }
Remove-Item -LiteralPath $link
foreach ($path in $paths) {
    if (Test-Path -LiteralPath $path) { throw "Uninstall left $path" }
}
# An upgrade of a registered legacy destination must stay in that directory.
New-Item -Path $registration -Force
New-ItemProperty -LiteralPath $registration -Name InstallLocation -Value $legacyDir -PropertyType String
Invoke-Setup $installer
if ((Get-ItemPropertyValue $registration InstallLocation) -ne $legacyDir -or
    (Test-Path -LiteralPath $homeDir)) {
    throw 'Legacy update created a second installation'
}
Get-Item -LiteralPath "$legacyDir\egit-gui.exe"
Invoke-Setup "$legacyDir\Uninstall.exe"
foreach ($path in $paths) {
    if (Test-Path -LiteralPath $path) { throw "Uninstall left $path" }
}
Get-Item -LiteralPath "$repo\example.txt"
