# Collect process-tree metrics without starting playback or touching the profile.
param(
 [ValidateSet("sonora","SonoraQA")][string]$ProcessName="sonora",
 [int[]]$AtSeconds=@(300,900,1800),
 [ValidateRange(3,60)][int]$WindowSeconds=10,
 [string]$Csv
)
$ErrorActionPreference="Stop"
$players=@(Get-Process -Name $ProcessName)
if($players.Count -ne 1){throw "Expected a single Sonora instance."}
$hostProcess=$players[0]
function Read-GlassTree {
 if($hostProcess.HasExited){throw "Sonora closed during measurement."}
 $all=Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'"
 $ids=@($hostProcess.Id)
 do {
   $more=@($all|Where-Object {$_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids}|ForEach-Object ProcessId)
   $ids+=$more
 }while($more.Count)
 Get-Process -Id $ids -ErrorAction SilentlyContinue | Select-Object Id,CPU,WorkingSet64,PrivateMemorySize64
}
$watch=[Diagnostics.Stopwatch]::StartNew()
foreach($target in $AtSeconds){
 if($target -lt 0){throw "Expected non-negative sampling times."}
 while($watch.Elapsed.TotalSeconds -lt $target-$WindowSeconds){
  if($hostProcess.HasExited){throw "Sonora closed."}
  Start-Sleep -Seconds 1
 }
 $a=@(Read-GlassTree)
 $start=$watch.Elapsed.TotalSeconds
 $gpu=@()
 do {
   Start-Sleep -Milliseconds 950
   $rows=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction SilentlyContinue |
      Where-Object {($_.Name -match '^pid_(\d+)_.*engtype_3D$') -and ([int]$Matches[1] -in $a.Id)}
   if($rows){$gpu+=($rows|Measure-Object UtilizationPercentage -Sum).Sum}
 }while($watch.Elapsed.TotalSeconds-$start -lt $WindowSeconds)
 $b=@(Read-GlassTree)
 $elapsed=$watch.Elapsed.TotalSeconds-$start
 $cpu=0
 foreach($p in $b){
   $prev=$a|Where-Object Id -eq $p.Id
   if($prev){$cpu+=$p.CPU-$prev.CPU}
 }
 $metrics=[pscustomobject]@{
   TargetSeconds=$target
   ElapsedSeconds=[math]::Round($watch.Elapsed.TotalSeconds,1)
   WindowSeconds=[math]::Round($elapsed,1)
   Processes=$b.Count
   StableSet=!(Compare-Object $a.Id $b.Id)
   PrivateMiB=[math]::Round(($b|Measure-Object PrivateMemorySize64 -Sum).Sum/1MB,1)
   WorkingSetMiB=[math]::Round(($b|Measure-Object WorkingSet64 -Sum).Sum/1MB,1)
   CpuPercent=[math]::Round(100*$cpu/$elapsed/[Environment]::ProcessorCount,3)
   Gpu3DSumPercent=if($gpu.Count){[math]::Round(($gpu|Measure-Object -Average).Average,2)}else{$null}
   GpuSamples=$gpu.Count
 }
 if($Csv){$metrics|Export-Csv -NoTypeInformation -Append -LiteralPath $Csv -Encoding UTF8}
 $metrics
}
