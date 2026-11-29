param(
    [switch]$Install,
    [string]$PythonExe,
    [switch]$NoBrowser,
    [ValidateRange(0,300)][int]$SmokeSeconds = 0
)
$ErrorActionPreference = 'Stop'
function Get-PeerHash([string]$Path) {
    $stream = [System.IO.File]::OpenRead((Join-Path $PSScriptRoot $Path))
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { return ([System.BitConverter]::ToString($sha.ComputeHash($stream))).Replace('-', '') }
    finally { $stream.Dispose(); $sha.Dispose() }
}
Push-Location -LiteralPath $PSScriptRoot
try {
    foreach ($program in @('node','npm.cmd','git')) {
        if (-not (Get-Command $program -ErrorAction SilentlyContinue)) { throw "Install $program first. See docs/WINDOWS.md." }
    }
    $nodeVersion = [version]((& node --version).TrimStart('v'))
    if (-not (($nodeVersion.Major -eq 20 -and $nodeVersion -ge [version]'20.19.0') -or $nodeVersion -ge [version]'22.12.0')) { throw 'Use Node 22.18 or another supported Node version (20.19+, 22.12+).' }
    $peerPython = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
    $receiptPath = Join-Path $PSScriptRoot '.venv/peer-install-receipt.json'
    if ($Install) {
        if (-not (Test-Path -LiteralPath $peerPython)) {
            if ($PythonExe) { & $PythonExe -m venv .venv }
            else { & py -3.12 -m venv .venv }
            if ($LASTEXITCODE -ne 0) { throw 'Python 3.12 is required. Install it or supply -PythonExe with its executable path.' }
        }
        & $peerPython -c 'import sys; assert sys.version_info[:2] == (3,12), "Use Python 3.12"'
        if ($LASTEXITCODE -ne 0) { throw 'The .venv must use Python 3.12; preserve any old environment before creating a replacement.' }
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw 'npm ci failed; startup stopped.' }
        & $peerPython -m pip install -r local_engine/requirements.txt
        if ($LASTEXITCODE -ne 0) { throw 'Python dependency installation failed; startup stopped.' }
        & $peerPython -m pip check
        if ($LASTEXITCODE -ne 0) { throw 'Python dependencies are inconsistent; startup stopped.' }
        @{ lock = (Get-PeerHash 'package-lock.json'); requirements = (Get-PeerHash 'local_engine/requirements.txt') } | ConvertTo-Json | Set-Content -LiteralPath $receiptPath -Encoding UTF8
    }
    if (-not (Test-Path -LiteralPath $receiptPath) -or -not (Test-Path -LiteralPath node_modules/vite/package.json)) { throw 'First run: .\Start-Peer.ps1 -Install. This installs pinned packages into node_modules and .venv.' }
    $receipt = Get-Content -LiteralPath $receiptPath -Raw | ConvertFrom-Json
    if ($receipt.lock -ne (Get-PeerHash 'package-lock.json') -or $receipt.requirements -ne (Get-PeerHash 'local_engine/requirements.txt')) { throw 'Dependency inputs changed. Run .\Start-Peer.ps1 -Install before starting.' }
    & $peerPython -c 'import skimage, numpy, scipy, pandas, PIL'
    if ($LASTEXITCODE -ne 0) { throw 'Python packages are unavailable. Run .\Start-Peer.ps1 -Install.' }
    & node scripts/build.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Public artifact verification/build failed; neither service was started.' }
    $peerArguments = @('scripts/start-local.py')
    if ($NoBrowser) { $peerArguments += '--no-browser' }
    if ($SmokeSeconds -gt 0) { $peerArguments += @('--smoke-seconds', $SmokeSeconds) }
    & $peerPython @peerArguments
    if ($LASTEXITCODE -ne 0) { throw 'Peer Local stopped with an error. Review the message above.' }
} finally {
    Pop-Location
}
