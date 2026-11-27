$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$deploymentRoot = Join-Path $projectRoot 'dist'
$mapDirectory = Join-Path $projectRoot 'map'
$geoJsonPath = Join-Path $mapDirectory 'data\spots.geojson'

if (-not (Test-Path -LiteralPath $mapDirectory -PathType Container)) {
    throw "Required publish directory was not found: $mapDirectory"
}
if (-not (Test-Path -LiteralPath $geoJsonPath -PathType Leaf)) {
    throw "Required map data file was not found: $geoJsonPath"
}

if (-not (Test-Path -LiteralPath $deploymentRoot -PathType Container)) {
    New-Item -ItemType Directory -Path $deploymentRoot | Out-Null
}

Copy-Item -LiteralPath $mapDirectory -Destination $deploymentRoot -Recurse -Force

Write-Output "Deployment files are ready in: $deploymentRoot"
Write-Output 'Upload the map/ folder inside this directory, preserving its data/ subfolder.'
