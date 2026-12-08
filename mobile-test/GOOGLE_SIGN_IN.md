# Google sign-in

For the completed local Cloud configuration and observed real-login results, see [LOCAL_GOOGLE_VERIFICATION.md](../docs/LOCAL_GOOGLE_VERIFICATION.md). Native device verification is still a separate test gate.

BALANCE uses Google Identity Services in the browser and the native Google Sign-In SDK in an Android/iOS development build. Both send the signed Google ID token to `POST /auth/google`; the backend verifies signature, expiry, issuer, audience and email verification, then issues the normal BALANCE access token. Browser requests also check their nonce. No client secret or Gemini API key is used.

## Google Cloud setup

1. Use the intended Google Cloud account/project, accept Google's account terms and complete any required account MFA directly in Google Console.
2. Configure Google Auth Platform branding (BALANCE, support/contact email), external audience, and only basic sign-in identity data. During testing add intended test users; do not request Gmail/Drive access.
3. Create a **Web application** OAuth client with authorized JavaScript origins `http://localhost`, `http://localhost:8081`, `http://127.0.0.1`, `http://127.0.0.1:8081`. Add the actual HTTPS production origin when deploying. The GIS popup uses a callback, so this flow does not need a redirect URI.
4. Set `GOOGLE_WEB_CLIENT_ID` in `backend/.env` and restart the backend. The app retrieves this public ID from `/auth/google/config`; Expo does not need to be rebuilt for a web-client-ID change. Optionally override it with `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in `mobile-test/.env.local`, keeping it in the backend audience allowlist.
5. For Android create an Android OAuth client in the same Cloud project with package `com.raghadnidal.balance` and **the SHA-1 of the certificate that actually signs the installed build**. Register development and production certificates separately. A JavaScript export is not an APK and has no signing fingerprint.
6. For iOS set `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` from an iOS OAuth client for bundle ID `com.raghadnidal.balance`. `app.config.js` derives the matching reversed URL scheme; no unrelated scheme is hardcoded.
7. Build an Android/iOS development client after native configuration. Expo Go has no Google native module; the app explains that requirement instead of crashing. Do not fabricate an OAuth ID or treat a mock sign-in as a real login.

`GOOGLE_CLIENT_IDS` optionally accepts additional comma-separated audiences. These are public OAuth IDs, never secrets. Unsupported/expired/unsigned tokens fail closed. An existing Google identity is not overwritten by an email match; non-Gmail/non-Workspace email matches require the original sign-in method. New-user welcome email is queued only after a successful database commit.

## Checks

- `npm run lint`
- `npm run typecheck`
- `npm run test:i18n`
- `npm run test:google`
- From `backend`: `python -m pip install -r requirements-test.txt`, then `python -m unittest test_google_auth -v`

The backend tests use real RSA-signed test tokens, an offline certificate transport, an isolated SQLite database and mocked email delivery. They cover successful new/returning sessions, wrong app/issuer, expiration, unsigned tokens, nonce mismatch, unverified email, account conflicts, unavailable Google verification and missing configuration. These tests validate integration logic; real Google account login additionally requires the Cloud setup above.
