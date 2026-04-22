# How to Build the Sage APK

The APK is built in the cloud by Expo's free build service (EAS Build).  
You run two commands from your computer — the rest happens automatically.

---

## What you need

- A free [Expo account](https://expo.dev/signup) (takes 1 minute)
- [Node.js](https://nodejs.org) installed on your computer (v18 or later)
- This project downloaded, **or** just run the commands inside the Replit Shell

---

## Steps

### 1 · Install the EAS command-line tool

```bash
npm install -g eas-cli
```

### 2 · Log in to your Expo account

```bash
eas login
```

Enter your Expo email and password when prompted.

### 3 · Link the project to your Expo account (first time only)

Inside the `artifacts/sage-mobile/` folder:

```bash
eas init --id sage-mobile
```

### 4 · Build the APK

```bash
eas build --platform android --profile preview
```

- The build runs on Expo's servers (takes ~5–10 minutes).
- When it finishes, EAS prints a **download link** for the `.apk` file.
- You can also find it at [expo.dev/builds](https://expo.dev/builds) in your account.

### 5 · Install on your phone

1. Open the download link on your Android phone.
2. Tap the downloaded file — Android will ask you to allow installs from unknown sources; tap **Allow**.
3. Install and open Sage.

---

## Test without building (instant)

While the build runs (or before building), you can test the full app on your phone right now:

1. Install **Expo Go** from the Google Play Store.
2. In Replit, open the mobile preview and scan the QR code with Expo Go.

---

## Notes

- `eas.json` and `app.json` are already configured — no extra setup needed.
- The Android package name is `com.sage.mentalwellness`.
- Free EAS accounts get **30 builds/month**.
- More info: [docs.expo.dev/build/introduction](https://docs.expo.dev/build/introduction/)
