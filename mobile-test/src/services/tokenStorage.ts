import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'balance_access_token';

// Save the access token on native devices
export async function saveAccessToken(
  token: string
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

// Read the previously saved access token
export async function getAccessToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }

  return await SecureStore.getItemAsync(TOKEN_KEY);
}

// Remove the access token during logout
export async function deleteAccessToken(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  await SecureStore.deleteItemAsync(TOKEN_KEY);
}
