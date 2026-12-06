import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
 
const TOKEN_KEY = 'balance_access_token';
 
// The token of the current session, kept in memory on every platform.
// On web it is never written to disk (lost when the page reloads).
let sessionToken: string | null = null;
 
// Save the access token (securely on native devices)
export async function saveAccessToken(
  token: string
): Promise<void> {
  sessionToken = token;
 
  if (Platform.OS === 'web') {
    return;
  }
 
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}
 
// Read the access token of this session or the saved one
export async function getAccessToken(): Promise<string | null> {
  if (sessionToken) {
    return sessionToken;
  }
 
  if (Platform.OS === 'web') {
    return null;
  }
 
  sessionToken = await SecureStore.getItemAsync(TOKEN_KEY);
  return sessionToken;
}
 
// Remove the access token during logout
export async function deleteAccessToken(): Promise<void> {
  sessionToken = null;
 
  if (Platform.OS === 'web') {
    return;
  }
 
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
