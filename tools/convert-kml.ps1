$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourceDirectory = Join-Path $projectRoot 'source'
$outputPath = Join-Path $projectRoot 'map\data\spots.geojson'
$invariantCulture = [System.Globalization.CultureInfo]::InvariantCulture

function Get-SpotLocationKey {
    param(
        [double]$Longitude,
        [double]$Latitude
    )

    return '{0},{1}' -f $Longitude.ToString('R', $invariantCulture), $Latitude.ToString('R', $invariantCulture)
}

$kmlFiles = @(Get-ChildItem -LiteralPath $sourceDirectory -Filter '*.kml' -File)
if ($kmlFiles.Count -ne 1) {
    throw "Expected exactly one KML file in $sourceDirectory, found $($kmlFiles.Count)."
}
$inputPath = $kmlFiles[0].FullName

$locationsByCoordinate = @{}
if (Test-Path -LiteralPath $outputPath -PathType Leaf) {
    $existingGeoJson = Get-Content -LiteralPath $outputPath -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($feature in $existingGeoJson.features) {
        $location = $feature.properties.location
        $coordinates = $feature.geometry.coordinates
        if (
            $location -and
            $location.country -is [string] -and
            $coordinates.Count -ge 2
        ) {
            $longitude = [double]$coordinates[0]
            $latitude = [double]$coordinates[1]
            $key = Get-SpotLocationKey $longitude $latitude
            $locationsByCoordinate[$key] = $location
        }
    }
}

$document = New-Object System.Xml.XmlDocument
$document.XmlResolver = $null
$document.Load($inputPath)

$namespaces = New-Object System.Xml.XmlNamespaceManager($document.NameTable)
$namespaces.AddNamespace('kml', 'http://www.opengis.net/kml/2.2')
$placemarks = $document.SelectNodes('//kml:Placemark', $namespaces)
$features = New-Object System.Collections.Generic.List[object]

function Get-SafeHttpsUrl {
    param([string]$Value)

    $decoded = [System.Net.WebUtility]::HtmlDecode($Value).Trim()
    $decoded = $decoded.TrimEnd([char[]]@('.', ',', ';', ')', ']'))
    $uri = $null
    if ([System.Uri]::TryCreate($decoded, [System.UriKind]::Absolute, [ref]$uri) -and
        $uri.Scheme -eq 'https' -and
        -not [string]::IsNullOrWhiteSpace($uri.Host)) {
        return $uri.AbsoluteUri
    }

    return $null
}

foreach ($placemark in $placemarks) {
    $nameNode = $placemark.SelectSingleNode('kml:name', $namespaces)
    if (-not $nameNode -or [string]::IsNullOrWhiteSpace($nameNode.InnerText)) {
        throw 'A Placemark is missing its name.'
    }

    $coordinatesNode = $placemark.SelectSingleNode('./kml:Point/kml:coordinates', $namespaces)
    if (-not $coordinatesNode) {
        throw "Placemark has no point coordinates: $($nameNode.InnerText)"
    }

    $coordinateParts = $coordinatesNode.InnerText.Trim() -split ','
    if ($coordinateParts.Count -lt 2) {
        throw "Invalid coordinates for Placemark: $($nameNode.InnerText)"
    }

    $longitude = 0.0
    $latitude = 0.0
    if (-not [double]::TryParse($coordinateParts[0].Trim(), [System.Globalization.NumberStyles]::Float, $invariantCulture, [ref]$longitude) -or
        -not [double]::TryParse($coordinateParts[1].Trim(), [System.Globalization.NumberStyles]::Float, $invariantCulture, [ref]$latitude) -or
        $longitude -lt -180 -or $longitude -gt 180 -or
        $latitude -lt -90 -or $latitude -gt 90) {
        throw "Invalid longitude/latitude for Placemark: $($nameNode.InnerText)"
    }

    $descriptionNode = $placemark.SelectSingleNode('kml:description', $namespaces)
    $description = if ($descriptionNode) { $descriptionNode.InnerText } else { '' }
    $links = New-Object System.Collections.Generic.List[string]
    $images = New-Object System.Collections.Generic.List[string]

    foreach ($match in [regex]::Matches($description, '(?i)\bhref\s*=\s*["'']([^"'']+)["'']')) {
        $safeUrl = Get-SafeHttpsUrl $match.Groups[1].Value
        if ($safeUrl) { $links.Add($safeUrl) }
    }
    foreach ($match in [regex]::Matches($description, '(?i)\bsrc\s*=\s*["'']([^"'']+)["'']')) {
        $safeUrl = Get-SafeHttpsUrl $match.Groups[1].Value
        if ($safeUrl) { $images.Add($safeUrl) }
    }
    $plainDescription = [regex]::Replace($description, '(?s)<[^>]*>', ' ')
    foreach ($match in [regex]::Matches($plainDescription, '(?i)https?://[^\s<>"'']+')) {
        $safeUrl = Get-SafeHttpsUrl $match.Value
        if ($safeUrl) { $links.Add($safeUrl) }
    }

    $note = [regex]::Replace($description, '(?is)<(script|style)\b[^>]*>.*?</\1\s*>', ' ')
    $note = [regex]::Replace($note, '(?i)<br\s*/?>', "`n")
    $note = [regex]::Replace($note, '(?s)<[^>]*>', ' ')
    $note = [System.Net.WebUtility]::HtmlDecode($note)
    $note = [regex]::Replace($note, '(?i)https?://\S+', ' ')
    $note = [regex]::Replace($note, '[\t\r ]+', ' ')
    $note = [regex]::Replace($note, ' *\n *', "`n").Trim()

    $properties = [ordered]@{
        name = $nameNode.InnerText.Trim()
        note = $note
        links = @($links | Select-Object -Unique)
        images = @($images | Select-Object -Unique)
    }
    $locationKey = Get-SpotLocationKey $longitude $latitude
    if ($locationsByCoordinate.ContainsKey($locationKey)) {
        $properties.location = $locationsByCoordinate[$locationKey]
    }

    $features.Add([ordered]@{
        type = 'Feature'
        geometry = [ordered]@{
            type = 'Point'
            coordinates = @($longitude, $latitude)
        }
        properties = $properties
    })
}

$featureArray = $features.ToArray()
$geoJson = [ordered]@{
    type = 'FeatureCollection'
    features = $featureArray
} | ConvertTo-Json -Depth 10

$outputDirectory = Split-Path -Parent $outputPath
if (-not (Test-Path -LiteralPath $outputDirectory -PathType Container)) {
    New-Item -ItemType Directory -Path $outputDirectory | Out-Null
}
[System.IO.File]::WriteAllText(
    $outputPath,
    $geoJson,
    (New-Object System.Text.UTF8Encoding($false))
)

Write-Output "Converted $($features.Count) placemarks to $outputPath"
