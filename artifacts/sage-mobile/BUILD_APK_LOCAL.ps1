param(
  [ValidateSet("eas", "local")]
  [string]$Mode = "eas"
)

$ErrorActionPreference = "Stop"

function Require-Command($Name, $InstallHint) {
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "$Name is required. $InstallHint"
  }
}

Push-Location $PSScriptRoot
try {
  Require-Command "node" "Install Node.js 20+ or 22+."
  Require-Command "pnpm" "Run: corepack enable"

  pnpm install --frozen-lockfile

  if ($Mode -eq "eas") {
    Require-Command "eas" "Run: pnpm exec eas --version, or install with: pnpm add -g eas-cli"
    pnpm exec eas build --platform android --profile preview --non-interactive
    return
  }

  Require-Command "npx" "Install Node.js 20+ or 22+."
  if (-not $env:JAVA_HOME) {
    $androidStudioJava = "C:\Program Files\Android\Android Studio\jbr"
    if (Test-Path -LiteralPath $androidStudioJava) {
      $env:JAVA_HOME = $androidStudioJava
      $env:Path = "$env:JAVA_HOME\bin;$env:Path"
    }
  }
  if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
    $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
    $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
    $env:Path = "$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\cmdline-tools\latest\bin;$env:Path"
  }

  pnpm exec expo prebuild --platform android --clean
  Push-Location android
  try {
    .\gradlew.bat assembleRelease
  }
  finally {
    Pop-Location
  }

  $apk = Join-Path $PSScriptRoot "android\app\build\outputs\apk\release\app-release.apk"
  if (-not (Test-Path -LiteralPath $apk)) {
    throw "Gradle completed, but APK was not found at $apk"
  }
  Write-Host "APK built: $apk"
}
finally {
  Pop-Location
}
