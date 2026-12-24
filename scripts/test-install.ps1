# Only run on a disposable Windows runner with a clean user profile.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$homeDir = Join-Path $env:LOCALAPPDATA 'Programs\MySoft\EGit'
$registration = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\MySoft.EGit'
$shortcuts = Join-Path ([Environment]::GetFolderPath('Programs')) 'MySoft EGit'
$settings = 'HKCU:\Software\MySoft\EGit\Setup'
if ($env:EGIT_RUNNER -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'Requires a disposable GitHub Windows runner'
}
foreach ($path in @($homeDir, $registration, $shortcuts, $settings)) {
    if (Test-Path -LiteralPath $path) { throw "Existing EGit installation at $path" }
}
function Invoke-Setup([string]$File) {
    $process = Start-Process -FilePath $File -ArgumentList '/S' -Wait -PassThru -WindowStyle Hidden
    if ($process.ExitCode) { throw "Setup failed with exit code $($process.ExitCode)" }
}
$installer = (Get-Item dist/*setup.exe).FullName
Invoke-Setup $installer
$expected = (Get-Content crates/gui/tauri.conf.json -Raw | ConvertFrom-Json).version
if ((Get-ItemPropertyValue $registration DisplayVersion) -ne $expected) {
    throw 'Unexpected installed version'
}
foreach ($name in @('EGit.lnk', 'EGit Terminal.lnk')) {
    Get-Item -LiteralPath (Join-Path $shortcuts $name)
}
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
Invoke-Setup $installer
& "$homeDir\context-menu.ps1"
$menus = @('*', 'Directory', 'Directory\Background')
foreach ($kind in $menus) {
    $root = "HKEY_CURRENT_USER\Software\Classes\$kind\shell\MySoft.EGit\shell"
    $arg = if ($kind -eq 'Directory\Background') { '%V' } else { '%1' }
    $actions = @{'00'='--open'; '02'='--history'; '11'='--gui'; '12'='--console'}
    if ($kind -eq '*') { $actions['07'] = '--blame' } else { $actions['05'] = '--projects' }
    foreach ($id in $actions.Keys) {
        $actual = [Microsoft.Win32.Registry]::GetValue("$root\$id\command", '', '')
        $wanted = '"{0}\egit-gui.exe" "{1}" {2}' -f $homeDir, $arg, $actions[$id]
        if ($actual -ne $wanted) { throw "Incorrect menu command for $kind $id" }
    }
}
Invoke-Setup "$homeDir\Uninstall.exe"
foreach ($kind in $menus) {
    if (Test-Path -LiteralPath "HKCU:\Software\Classes\$kind\shell\MySoft.EGit") {
        throw "Uninstall left the $kind menu"
    }
}
foreach ($path in @($homeDir, $registration, $shortcuts, $settings)) {
    if (Test-Path -LiteralPath $path) { throw "Uninstall left $path" }
}
Get-Item -LiteralPath "$repo\example.txt"
