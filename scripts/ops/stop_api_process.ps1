param([int]$ApiPort = 28000)

$ErrorActionPreference = 'Stop'
$listeners = @(Get-NetTCPConnection -LocalPort $ApiPort -State Listen -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty OwningProcess -Unique)

foreach ($listenerId in $listeners) {
    $apiProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$listenerId"
    if ($apiProcess.CommandLine -notlike '*uvicorn reflexlearn.main:app*') {
        throw "端口 $ApiPort 属于其他服务，拒绝停止 PID $listenerId"
    }
    Write-Output "Stopping ReflexLearn API PID $listenerId on :$ApiPort"
    Stop-Process -Id $listenerId
}

if ($listeners.Count -eq 0) {
    Write-Output "No ReflexLearn API listener on :$ApiPort"
}
