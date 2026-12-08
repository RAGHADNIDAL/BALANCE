import { Platform, TurboModuleRegistry } from 'react-native';
import { getGoogleAuthConfig } from './api';

export type GoogleSignInResult =
  | { status: 'success'; idToken: string }
  | { status: 'cancelled' }
  | { status: 'unavailable' }
  | { status: 'not_configured' };

type GoogleModule = typeof import('@react-native-google-signin/google-signin');
let cachedModule: GoogleModule | null | undefined;
let configuredClientId: string | undefined;

async function loadGoogleModule(): Promise<GoogleModule | null> {
  if (Platform.OS === 'web') return null;
  if (cachedModule !== undefined) return cachedModule;
  if (TurboModuleRegistry.get('RNGoogleSignin') == null) return null;
  // Dynamic import keeps Expo Go safe and retains the library's real types.
  cachedModule = await import('@react-native-google-signin/google-signin');
  return cachedModule;
}

export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  const google = await loadGoogleModule();
  if (!google) return { status: 'unavailable' };
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
    || (await getGoogleAuthConfig()).web_client_id;
  if (!webClientId) return { status: 'not_configured' };
  const { GoogleSignin, isSuccessResponse, isErrorWithCode, statusCodes } = google;
  try {
    if (configuredClientId !== webClientId) {
      GoogleSignin.configure({ webClientId, iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID });
      configuredClientId = webClientId;
    }
    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return { status: 'cancelled' };
    if (!response.data.idToken) throw new Error('Google did not return an ID token');
    return { status: 'success', idToken: response.data.idToken };
  } catch (error) {
    if (isErrorWithCode(error) && (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS)) {
      return { status: 'cancelled' };
    }
    throw error;
  }
}

export async function signOutFromGoogle(): Promise<void> {
  try {
    const google = await loadGoogleModule();
    if (google) await google.GoogleSignin.signOut();
  } catch { /* An unavailable provider must never block BALANCE logout. */ }
}
