$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$queueFile = Join-Path $projectRoot "data\location-enrichment-queue.json"
$communities = @(
  "Bradford",
  "Bond Head",
  "Coulson's Hill",
  "Deerhurst",
  "Dunkerron",
  "Gilford",
  "Green Valley",
  "Newton Robinson",
  "Pinkerton",
  "Scotch Settlement",
  "West Gwillimbury"
)

function Get-CommunityJob([string]$community) {
  $queue = Get-Content -LiteralPath $queueFile -Raw | ConvertFrom-Json
  if ($community -eq "Bradford") {
    return $queue | Where-Object { $_.location -eq "Bradford West Gwillimbury" -and -not $_.community } | Select-Object -First 1
  }
  return $queue | Where-Object { $_.location -eq "Bradford West Gwillimbury" -and $_.community -eq $community } | Select-Object -First 1
}

Set-Location -LiteralPath $projectRoot
$env:LOCALPLAY_ENRICHMENT_LOCATIONS = "Bradford West Gwillimbury"
$env:LOCALPLAY_ENRICHMENT_MUNICIPALITY = "Bradford West Gwillimbury"
$env:LOCALPLAY_ENRICHMENT_PROVINCE = "Ontario"
$env:LOCALPLAY_ENRICHMENT_BATCH_SIZE = "1"
$env:LOCALPLAY_ENRICHMENT_ACTIVITY_BATCH_SIZE = "100"

foreach ($community in $communities) {
  $job = Get-CommunityJob $community
  if ($job -and ($job.status -eq "complete" -or [int]$job.activitySearchCompleted -ge [int]$job.activitySearchTotal)) {
    Write-Output "SKIP complete: $community ($($job.activitySearchCompleted)/$($job.activitySearchTotal))"
    continue
  }

  if ($community -eq "Bradford") { Remove-Item Env:LOCALPLAY_ENRICHMENT_COMMUNITY -ErrorAction SilentlyContinue }
  else { $env:LOCALPLAY_ENRICHMENT_COMMUNITY = $community }

  for ($attempt = 1; $attempt -le 30; $attempt++) {
    $job = Get-CommunityJob $community
    if ($job -and ($job.status -eq "complete" -or [int]$job.activitySearchCompleted -ge [int]$job.activitySearchTotal)) { break }
    Write-Output "RUN $community pass $attempt"
    & node --env-file=.env.local scripts\enrich-search-locations.mjs
    if ($LASTEXITCODE -ne 0) { Write-Output "RETRY $community after exit $LASTEXITCODE" }
  }

  $job = Get-CommunityJob $community
  Write-Output "DONE $community status=$($job.status) activities=$($job.activitySearchCompleted)/$($job.activitySearchTotal) programs=$($job.programCount) organizations=$($job.organizationCount)"
}
