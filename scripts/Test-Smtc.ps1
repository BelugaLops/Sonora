# Windows PowerShell 5.1. Only controls the explicit PCM test track.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$managerType=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
$mediaType=[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
function Wait-WinRT($operation,[type]$type) {
    $method=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'} | Select-Object -First 1
    $task=$method.MakeGenericMethod($type).Invoke($null,@($operation))
    if (-not $task.Wait(5000)) { throw 'Timeout' }
    $task.Result
}
$mgr=Wait-WinRT ($managerType::RequestAsync()) $managerType
$matched=$false
foreach($session in $mgr.GetSessions()){
 if ($session.SourceAppUserModelId -notmatch 'sonora') {continue}
 $meta=Wait-WinRT ($session.TryGetMediaPropertiesAsync()) $mediaType
 if ($meta.Title -ne 'PCM 1' -or $meta.Artist -ne 'Teste') {continue}
 $matched=$true
 $session.GetPlaybackInfo().PlaybackStatus
 "Pause = $(Wait-WinRT ($session.TryPauseAsync()) ([bool]))"
 Start-Sleep -Milliseconds 700
 $session.GetPlaybackInfo().PlaybackStatus
 "Play = $(Wait-WinRT ($session.TryPlayAsync()) ([bool]))"
 Start-Sleep -Milliseconds 900
 $session.GetPlaybackInfo().PlaybackStatus
}
if(!$matched){throw 'PCM session not found'}
