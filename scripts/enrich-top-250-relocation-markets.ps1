$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$manifestFile = Join-Path $projectRoot "data\top-250-relocation-markets.json"
$queueFile = Join-Path $projectRoot "data\location-enrichment-queue.json"

Set-Location -LiteralPath $projectRoot
$targets = Get-Content -LiteralPath $manifestFile -Raw -Encoding UTF8 | ConvertFrom-Json
$env:LOCALPLAY_ENRICHMENT_PRIORITY = "top-250-relocation-market"
$env:LOCALPLAY_ENRICHMENT_BATCH_SIZE = "1"
$env:LOCALPLAY_ENRICHMENT_ACTIVITY_BATCH_SIZE = "25"
$env:NODE_OPTIONS = "--max-old-space-size=2048"
Remove-Item Env:LOCALPLAY_ENRICHMENT_LOCATIONS -ErrorAction SilentlyContinue
Remove-Item Env:LOCALPLAY_ENRICHMENT_COMMUNITY -ErrorAction SilentlyContinue
Remove-Item Env:LOCALPLAY_ENRICHMENT_MUNICIPALITY -ErrorAction SilentlyContinue
Remove-Item Env:LOCALPLAY_ENRICHMENT_PROVINCE -ErrorAction SilentlyContinue

while ($true) {
  # Recover records left in `running` when a previous worker was interrupted.
  & node scripts\recover-stale-location-enrichment.mjs "top-250-relocation-market"
  if ($LASTEXITCODE -ne 0) {
    Write-Output "RETRY stale-run recovery exited $LASTEXITCODE"
    Start-Sleep -Seconds 30
    continue
  }

  $state = & node scripts\location-enrichment-state.mjs | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0) {
    Write-Output "RETRY queue-state inspection exited $LASTEXITCODE"
    Start-Sleep -Seconds 30
    continue
  }
  if ([int]$state.remainingCount -eq 0) {
    Write-Output "DONE top-250 relocation enrichment"
    break
  }

  if ([int]$state.readyCount -eq 0) {
    Write-Output "WAIT no due targets; next=$($state.nextDue.location), $($state.nextDue.province) at $($state.nextDue.nextAttemptAt)"
    Start-Sleep -Seconds 300
    continue
  }

  $next = $state.next
  Write-Output "RUN rank=$($next.rank) $($next.location), $($next.province) activities=$($next.completed)/196 remaining=$($state.remainingCount)"
  & node --max-old-space-size=2048 --env-file=.env.local scripts\enrich-search-locations.mjs
  if ($LASTEXITCODE -ne 0) {
    Write-Output "RETRY worker exited $LASTEXITCODE"
    Start-Sleep -Seconds 30
    continue
  }

  $status = Get-Content -LiteralPath (Join-Path $projectRoot "data\location-enrichment-status.json") -Raw -Encoding UTF8 | ConvertFrom-Json
  if ([int]$status.processedLocations -eq 0) {
    Write-Output "WAIT worker found no eligible target"
    Start-Sleep -Seconds 60
  }
}
