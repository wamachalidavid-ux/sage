# Sage APK Build Status

I prepared the Expo Android project for an APK build, but this Windows session cannot produce the APK yet because Expo cloud builds require authentication:

- Node.js is installed and usable at `C:\Program Files\nodejs\node.exe`.
- Dependencies have been installed with pnpm using `--ignore-scripts` because Windows blocked one local `esbuild` lifecycle spawn.
- EAS CLI is installed locally at `C:\Users\Wamachali\Downloads\Sage\tools\node_modules\eas-cli`.
- EAS cloud build is blocked until `EXPO_TOKEN` is provided.
- Java is available at `C:\Program Files\Android\Android Studio\jbr\bin\java.exe`.
- Android SDK was not found at `C:\Users\Wamachali\AppData\Local\Android\Sdk`.
- No prebuilt `.apk` or native `android` project is currently present in `artifacts/sage-mobile`.

## Fastest APK Path

1. Create an Expo access token:

Open your Expo account access token settings, create a token, then run:

```powershell
cd C:\Users\Wamachali\Downloads\Sage\Sage\artifacts\sage-mobile
.\BUILD_APK_EAS.ps1 -ExpoToken YOUR_TOKEN_HERE
```

The existing `eas.json` preview profile already sets Android `buildType` to `apk`.

## Local APK Path

Install the Android SDK through Android Studio, then run:

```powershell
cd C:\Users\Wamachali\Downloads\Sage\Sage\artifacts\sage-mobile
.\BUILD_APK_LOCAL.ps1 -Mode local
```

Expected output:

```text
android\app\build\outputs\apk\release\app-release.apk
```
