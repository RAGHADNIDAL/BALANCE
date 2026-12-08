# BALANCE local OAuth verification

Verified on 09 December 2026 (Asia/Riyadh).

- Source branch: `feature/arabic-english-localization`
- Translation commit: `7ccf9e0`
- Google integration / lint fixes: `68bf8c4`
- Google Cloud project: `BALANCE Local Dev` (`balance-local-dev-20261209`)
- Publishing status: Testing; the project owner's account is a test user.
- Identity scopes: openid, userinfo.email, userinfo.profile only.
- Web client: `BALANCE Local Web`
- Public web client ID: `802729720975-j5co8di5e9ftqn37608f4hdbfdq19fjg.apps.googleusercontent.com`
- Web origins: http://localhost, http://localhost:8081, http://127.0.0.1, http://127.0.0.1:8081.
- Android client: `BALANCE Android - Expo SDK 58 Local Debug`
- Public Android client ID: `802729720975-r523uqf1356busb35vl51apqhnits76k.apps.googleusercontent.com`
- Android package: `com.raghadnidal.balance`.
- Registered local-debug SHA-1: `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25`.
- Fingerprint source: `package/android/app/debug.keystore` in the installed Expo SDK 58 template. Confirm the certificate on the actual installed APK; release / Play / EAS signing can differ.
- Local backend `.env` contains GOOGLE_WEB_CLIENT_ID. The file remains ignored by Git.
- Real Google login in Chrome succeeded twice, including a returning login while Arabic was selected.
- Both real POST /auth/google requests returned 200; authenticated GET /users/me returned 200.
- Database check found exactly one user for the tested Google identity, with auth_provider=google.
- Profile and dashboard worked; changing language kept the authenticated account open.
- Lint, TypeScript, localization checks, Google client checks, 11 signed-token backend tests and Android Hermes export passed.
- Native Android account selection on a device/emulator has not been executed. The workstation has no Android SDK/device. Native OAuth registration and JS export are not a device sign-in test.

The ID-token integration does not use a Google client secret. No Gemini key, JWT secret, Google client secret, real token or private signing key belongs in the training guide or source bundle.
