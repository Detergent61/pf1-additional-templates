param([ValidateSet('all', 'pf1-v11', 'pf1-v12')][string]$Target = 'all')
$ErrorActionPreference = 'Stop'
$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$output = Join-Path $projectRoot 'dist'
$targets = if ($Target -eq 'all') { @('pf1-v11', 'pf1-v12') } else { @($Target) }
foreach ($distribution in $targets) {
    $source = if ($distribution -eq 'pf1-v11') { $projectRoot } else { Join-Path $projectRoot 'pf1-v12' }
    $manifest = Get-Content -LiteralPath (Join-Path $source 'module.json') -Raw | ConvertFrom-Json
    $stage = Join-Path $output ('stage-' + [guid]::NewGuid().ToString('N'))
    $moduleDirectory = Join-Path $stage $manifest.id
    New-Item -ItemType Directory -Force -Path $moduleDirectory | Out-Null
    foreach ($entry in @('module.json', 'scripts', 'styles', 'README.md', 'CHANGELOG.md')) {
        Copy-Item -LiteralPath (Join-Path $source $entry) -Destination $moduleDirectory -Recurse -Force
    }
    $archive = Join-Path $output ($manifest.id + '-' + $manifest.version + '-' + $distribution + '.zip')
    Compress-Archive -LiteralPath $moduleDirectory -DestinationPath $archive -Force
    $manifestPath = Join-Path $output ('module-' + $distribution + '.json')
    Copy-Item -LiteralPath (Join-Path $source 'module.json') -Destination $manifestPath -Force
    Write-Output $archive
    Write-Output $manifestPath
}
