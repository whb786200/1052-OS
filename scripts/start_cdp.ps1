$chrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"

# Kill existing Chrome
Get-Process -Name chrome -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 3

# Start Chrome with CDP
Start-Process $chrome -ArgumentList "--remote-debugging-port=9222", "--no-first-run", "--no-default-browser-check"
Start-Sleep 5

# Check CDP
try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:9222/json" -TimeoutSec 5
    $targets = $resp.Content | ConvertFrom-Json
    Write-Output "CDP OK: $($targets.Count) targets"
    Write-Output $targets[0].webSocketDebuggerUrl
} catch {
    Write-Output "CDP Error: $_"
}
