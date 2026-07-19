param(
    [Parameter(Mandatory = $true)]
    [string]$Path
)

$ErrorActionPreference = "Stop"

$script = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
$block = [scriptblock]::Create($script)
& $block
