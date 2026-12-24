#requires -Version 5.1
[CmdletBinding()]
param([switch]$Installer)

$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    $hostInfo = rustc -vV
    if ($LASTEXITCODE -ne 0) { throw 'rustc -vV failed' }
    $target = ($hostInfo | Where-Object { $_ -like 'host: *' }) -replace '^host: ', ''
    if ($target -notmatch '^[a-zA-Z0-9_]+-pc-windows-[a-zA-Z0-9_]+$') {
        throw 'Use package.sh on Linux or macOS'
    }
    if ($Installer -and $target -ne 'x86_64-pc-windows-msvc') {
        throw 'The Windows installer currently requires x86_64-pc-windows-msvc'
    }

    cargo fetch --locked
    if ($LASTEXITCODE) { throw 'Failed to fetch locked dependency archives' }
    python tools/third_party.py
    if ($LASTEXITCODE) { throw 'Failed to generate third-party notices' }
    cargo build --workspace --bins --release --locked --target-dir target
    if ($LASTEXITCODE -ne 0) { throw 'Cargo build failed' }

    $name = "EGit-$target"
    $package = New-Item -ItemType Directory -Force -Path "dist/$name"
    $sources = @(
        "target/release/egit.exe"
        "target/release/egit-gui.exe"
        "target/release/egit-tui.exe"
        'scripts/context-menu.ps1'
        'README.md'
        'LICENSE'
        'dist/THIRD_PARTY_NOTICES.txt'
        'docs/build.md'
        'docs/native.md'
    )
    $files = foreach ($source in $sources) {
        $copy = Copy-Item -LiteralPath $source -Destination $package.FullName -Force -PassThru
        $copy.FullName
    }
    # Include only this build's files, even when dist contains prior releases.
    $archive = "dist/$name.zip"
    Compress-Archive -LiteralPath $files -DestinationPath $archive -Force
    # Keep the directory prefix in the ZIP and exclude any files from earlier builds.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $icons = Get-ChildItem -LiteralPath 'scripts/menu-icons' -Filter '*.ico' -File
    if ($icons.Count -ne 14) { throw 'Expected 14 Explorer command icons' }
    $iconDir = New-Item -ItemType Directory -Force -Path "$($package.FullName)/menu-icons"
    $zip = [IO.Compression.ZipFile]::Open((Resolve-Path -LiteralPath $archive).Path, 'Update')
    try {
        foreach ($icon in $icons) {
            $copy = Copy-Item -LiteralPath $icon.FullName -Destination $iconDir.FullName -Force -PassThru
            $null = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $copy.FullName, "menu-icons/$($icon.Name)")
        }
    } finally { $zip.Dispose() }
    Get-FileHash -LiteralPath $archive -Algorithm SHA256
    if ($Installer) {
        & (Join-Path $PSScriptRoot 'installer.ps1')
    }
} finally {
    Pop-Location
}
