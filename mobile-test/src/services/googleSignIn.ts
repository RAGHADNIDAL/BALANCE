import { Platform, TurboModuleRegistry } from 'react-native';
// What the button receives back
export type GoogleSignInResult =
  | { status: 'success'; idToken: string }
  | { status: 'cancelled' }
  // The Google library is not inside this app (Expo Go or web)
  | { status: 'unavailable' }
  // The Google client ids are missing in .env
  | { status: 'not_configured' };

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

// The library is native code. In Expo Go it does not exist, and importing it
// at the top of a file would crash the whole app. So we load it only when
// the button is pressed, inside try/catch.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GoogleModule = any;

let cachedModule: GoogleModule | null | undefined;
let configured = false;

function loadGoogleModule(): GoogleModule | null {
  if (Platform.OS === 'web') {
    return null;
  }

  if (cachedModule !== undefined) {
    return cachedModule;
  }

  // Expo Go does not contain the Google native code. Check first,
  // so we never load the library there (it would show a red error screen).
  if (TurboModuleRegistry.get('RNGoogleSignin') == null) {
    cachedModule = null;
    return cachedModule;
  }

  try {
    cachedModule = require('@react-native-google-signin/google-signin');
  } catch {
    cachedModule = null;
  }

  return cachedModule;
}

// Open the Google sign-in window and return the ID token
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const google = loadGoogleModule();

  if (!google) {
    return { status: 'unavailable' };
  }

  if (!WEB_CLIENT_ID) {
    return { status: 'not_configured' };
  }

  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } =
    google;

  try {
    // Configure only once
    if (!configured) {
      GoogleSignin.configure({
        // The WEB client id: Google puts it inside the token,
        // and the backend checks it (GOOGLE_CLIENT_IDS)
        webClientId: WEB_CLIENT_ID,
        iosClientId: IOS_CLIENT_ID,
      });
      configured = true;
    }

    await GoogleSignin.hasPlayServices({
      showPlayServicesUpdateDialog: true,
    });

    const response = await GoogleSignin.signIn();

    // The user closed the Google window
    if (!isSuccessResponse(response)) {
      return { status: 'cancelled' };
    }

    const idToken = response.data.idToken;

    if (!idToken) {
      throw new Error('Google did not return an ID token');
    }

    return { status: 'success', idToken };
  } catch (error) {
    if (isErrorWithCode(error)) {
      const { code } = error as { code: string };

      if (
        code === statusCodes.SIGN_IN_CANCELLED ||
        code === statusCodes.IN_PROGRESS
      ) {
        return { status: 'cancelled' };
      }
    }

    throw error;
  }
}

// Sign out from Google too, so the next login asks which account to use
export async function signOutFromGoogle(): Promise<void> {
  const google = loadGoogleModule();

  if (!google) {
    return;
  }

  try {
    await google.GoogleSignin.signOut();
  } catch {
    // Not signed in with Google: nothing to do
  }
}