 = Get-Clipboard -Raw
 = @{
    data = 
    name = 'shot01_stargate_glow.png'
} | ConvertTo-Json -Compress
Invoke-RestMethod -Uri 'http://119.29.168.239:8897/upload' -Method Post -Body  -ContentType 'application/json'