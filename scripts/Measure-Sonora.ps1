param([string]$Executable, [int]$Seconds=15)
$ErrorActionPreference="Stop"
if ($Executable) {
    if (Get-Process sonora -ErrorAction SilentlyContinue) {throw 'Close Sonora before measuring startup'}
    $timer=[Diagnostics.Stopwatch]::StartNew()
    $player=Start-Process -FilePath $Executable -PassThru
    do {
        Start-Sleep -Milliseconds 20
        $player.Refresh()
    } while ($player.MainWindowTitle -ne "Sonora" -and $timer.Elapsed.TotalSeconds -lt 30 -and !$player.HasExited)
    if ($player.MainWindowTitle -ne "Sonora"){throw 'No visible window'}
    "WindowMs = $($timer.ElapsedMilliseconds)"
    Start-Sleep -Seconds 15
} else {$player=Get-Process sonora}
function Get-SonoraTree {
    $all=Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'"
    $ids=@($player.Id)
    do {
        $more=@($all | Where-Object { $_.ParentProcessId -in $ids -and $_.ProcessId -notin $ids } | ForEach-Object ProcessId)
        $ids+=$more
    } while($more.Count)
    Get-Process -Id $ids -ErrorAction SilentlyContinue | Select-Object Id, CPU, WorkingSet64, PrivateMemorySize64
}
$sample1=@(Get-SonoraTree)
$watch=[Diagnostics.Stopwatch]::StartNew()
Start-Sleep -Seconds $Seconds
$sample2=@(Get-SonoraTree)
$watch.Stop()
$cpu=0
foreach($process in $sample2){
    $previous=$sample1 | Where-Object Id -eq $process.Id
    if ($previous){ $cpu+=$process.CPU-$previous.CPU }
}
[pscustomobject]@{
    Processes=$sample2.Count
    HostWorkingSetMiB=[math]::Round(($sample2 | Where-Object Id -eq $player.Id).WorkingSet64/1MB,1)
    TotalWorkingSetMiB=[math]::Round(($sample2 | Measure-Object WorkingSet64 -Sum).Sum/1MB,1)
    PrivateBytesMiB=[math]::Round(($sample2 | Measure-Object PrivateMemorySize64 -Sum).Sum/1MB,1)
    Seconds=[math]::Round($watch.Elapsed.TotalSeconds,2)
    MeanCpuPercent=[math]::Round($cpu*100/[Environment]::ProcessorCount/$watch.Elapsed.TotalSeconds,3)
    StableProcessSet=!(Compare-Object $sample1.Id $sample2.Id)
}

