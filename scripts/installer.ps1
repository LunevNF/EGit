#requires -Version 5.1
[CmdletBinding()]
param([string]$MakeNSIS = $env:EGIT_MAKENSIS)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$package = Join-Path $root 'dist\EGit-x86_64-pc-windows-msvc'
$staging = Join-Path $root '.work\installer-x64'
$config = Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'crates\gui\tauri.conf.json') | ConvertFrom-Json
$version = $config.version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a numeric major.minor.patch version' }
$official = "EGit-$version-windows-x64-setup.exe"
$output = Join-Path $root "dist\$official"
if (!$MakeNSIS) {
    $cmd = Get-Command makensis.exe -CommandType Application -ErrorAction SilentlyContinue
    if ($cmd) { $MakeNSIS = $cmd.Source }
    else {
        $MakeNSIS = @(
            "$env:LOCALAPPDATA\tauri\NSIS\makensis.exe",
            "${env:ProgramFiles(x86)}\NSIS\makensis.exe",
            "$env:ProgramFiles\NSIS\makensis.exe"
        ) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    }
}
if (!$MakeNSIS -or !(Test-Path -LiteralPath $MakeNSIS -PathType Leaf)) {
    throw 'Install NSIS 3 with MUI2 or specify -MakeNSIS with an absolute path to makensis.exe'
}
$null = New-Item -ItemType Directory -Force -Path $staging
$inputFiles = 'egit.exe','egit-gui.exe','egit-tui.exe','context-menu.ps1','LICENSE','THIRD_PARTY_NOTICES.txt','README.md','build.md','native.md'
$defines = @("/DAPP_VERSION=$version", "/DDIST_DIR=$staging", "/DOUTPUT_FILE=$staging\$official")
$thumb = $env:EGIT_SIGN_THUMBPRINT
if ($thumb) {
    if ($thumb -notmatch '^[0-9A-Fa-f]{40}$') { throw 'EGIT_SIGN_THUMBPRINT must be 40 hex characters' }
    $certificate = Get-Item -LiteralPath "Cert:\CurrentUser\My\$thumb"
    $now = Get-Date
    if (!$certificate.HasPrivateKey -or $certificate.NotAfter -lt $now -or $certificate.NotBefore -gt $now) {
        throw 'Selected code signing certificate is unavailable or outside its validity interval'
    }
    $signTool = Get-Command signtool.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Source
    if (!$signTool) {
        $signTool = Get-ChildItem -Path "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\signtool.exe" |
            Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
    }
    if (!$signTool) { throw 'Windows SDK signtool.exe not found' }
    $defines += "/DSIGNTOOL=$signTool", "/DTHUMB=$thumb"
}
function Set-EGitSignature([string]$File) {
    & $signTool sign /sha1 $thumb /fd SHA256 /tr 'http://timestamp.digicert.com' /td SHA256 $File
    if ($LASTEXITCODE -ne 0) { throw "Signing failed for $File" }
    & $signTool verify /pa $File
    if ($LASTEXITCODE -ne 0) { throw "Signature verification failed for $File" }
}
foreach ($name in $inputFiles) {
    $source = Join-Path $package $name
    if (!(Test-Path -LiteralPath $source -PathType Leaf)) { throw "Missing $source. Run scripts/package.ps1 first." }
    $file = Copy-Item -LiteralPath $source -Destination $staging -Force -PassThru
    if ($thumb -and $file.Extension -eq '.exe') { Set-EGitSignature $file.FullName }
}
$iconDir = New-Item -ItemType Directory -Force -Path "$staging\menu-icons"
foreach ($icon in Get-ChildItem -LiteralPath "$PSScriptRoot\menu-icons" -Filter '*.ico' -File) {
    $source = Join-Path $package "menu-icons\$($icon.Name)"
    Copy-Item -LiteralPath $source -Destination $iconDir.FullName -Force
}
& $MakeNSIS /V2 /WX @defines (Join-Path $PSScriptRoot 'installer.nsi')
if ($LASTEXITCODE -ne 0) { throw 'NSIS did not produce the installer' }
$setup = Join-Path $staging $official
if ($thumb) { Set-EGitSignature $setup } else { Write-Warning 'Unsigned preview. No signing identity selected.' }
Copy-Item -LiteralPath $setup -Destination $output -Force
Get-FileHash -LiteralPath $output -Algorithm SHA256
