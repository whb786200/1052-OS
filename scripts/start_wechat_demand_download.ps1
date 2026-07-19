param(
  [Parameter(Mandatory = $true)]
  [string]$Url,

  [string]$SourceId = "",
  [string]$SourceName = "",
  [int]$StartPage = 1,
  [string]$ApiBase = "http://localhost:10053",
  [string]$ToolPath = "D:\ruanjian\微信公众号文章批量下载工具\微信公众号批量下载工具4.6\微信公众号批量下载工具4.6.exe",
  [switch]$NoApi
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ToolPath)) {
  throw "未找到微信公众号批量下载工具：$ToolPath"
}

if ($StartPage -lt 1) {
  $StartPage = 1
}

Set-Clipboard -Value $Url
Start-Process -FilePath $ToolPath

Write-Host ""
Write-Host "已复制网址到剪贴板，并启动微信公众号批量下载工具。"
Write-Host "当前起始页：$StartPage"
Write-Host "手动步骤："
Write-Host "1. 把剪贴板里的链接发到微信文件传输助手。"
Write-Host "2. 在微信中点击链接，等待工具提示密钥获取成功。"
Write-Host "3. 批量下载时只勾选“评论及回复”。"
Write-Host "4. 如果下载卡住，在需求雷达里记录当前页，下次从该页继续。"

if ($NoApi -or [string]::IsNullOrWhiteSpace($SourceId)) {
  return
}

$headers = @{}
if (-not [string]::IsNullOrWhiteSpace($env:MARKET_DEMAND_API_TOKEN)) {
  $headers["x-market-demand-token"] = $env:MARKET_DEMAND_API_TOKEN
}

$body = @{
  sourceId = $SourceId
  startPage = $StartPage
  status = "waiting-wechat-click"
  keyStatus = "waiting"
  downloader = "wechat-batch-tool-46"
  notes = if ($SourceName) { "脚本启动：$SourceName" } else { "脚本启动" }
} | ConvertTo-Json -Depth 4

try {
  $session = Invoke-RestMethod `
    -Uri "$ApiBase/api/market-demand/sessions" `
    -Method Post `
    -ContentType "application/json" `
    -Headers $headers `
    -Body $body
  Write-Host "已登记下载任务：$($session.id)"
} catch {
  Write-Warning "工具已启动，但后端任务登记失败：$($_.Exception.Message)"
}
