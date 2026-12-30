param([ValidateSet('Install', 'Remove')][string]$Action = 'Install')
$ErrorActionPreference = 'Stop'
$folder = [Environment]::GetFolderPath('Startup')
$link = Join-Path $folder 'XD Manager - MoMo Relay.lnk'
if ($Action -eq 'Remove') {
    if (Test-Path -LiteralPath $link) { Remove-Item -LiteralPath $link }
    Write-Output 'MoMo Relay removed from Startup. Close any running relay separately.'
    exit
}
$node = (Get-Command node.exe -CommandType Application).Source
$null = Get-Command npx.cmd -CommandType Application
$script = Join-Path $PSScriptRoot 'momo-vn-relay.cjs'
if (!(Test-Path -LiteralPath $script)) { throw 'Missing momo-vn-relay.cjs' }
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($link)
$shortcut.TargetPath = $node
$shortcut.WorkingDirectory = $PSScriptRoot
$shortcut.Arguments = '"' + $script + '" --startup'
$shortcut.WindowStyle = 7
$shortcut.Description = 'XD Manager MoMo Sandbox relay and Cloudflare tunnel'
$shortcut.Save()
Write-Output 'MoMo Relay will start minimized on next Windows sign-in.'
