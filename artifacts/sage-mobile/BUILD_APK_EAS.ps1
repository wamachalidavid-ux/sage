param(
  [string]$ExpoToken = $env:EXPO_TOKEN
)

$ErrorActionPreference = "Stop"

if (-not $ExpoToken) {
  throw "EXPO_TOKEN is required. Create one at https://expo.dev/accounts/[account]/settings/access-tokens, then run: .\BUILD_APK_EAS.ps1 -ExpoToken YOUR_TOKEN"
}

$repoRoot = Resolve-Path "$PSScriptRoot\..\.."
$toolsRoot = "C:\Users\Wamachali\Downloads\Sage\tools"
$easCli = Join-Path $toolsRoot "node_modules\eas-cli\bin\run"

if (-not (Test-Path -LiteralPath $easCli)) {
  throw "EAS CLI was not found at $easCli"
}

$env:EXPO_TOKEN = $ExpoToken
$env:APPDATA = "C:\Users\Wamachali\Downloads\Sage\appdata"
$env:LOCALAPPDATA = "C:\Users\Wamachali\Downloads\Sage\localappdata"
$env:Path = "C:\Program Files\nodejs;$env:Path"

Push-Location $PSScriptRoot
try {
  & "C:\Program Files\nodejs\node.exe" $easCli build --platform android --profile preview --non-interactive
}
finally {
  Pop-Location
}
