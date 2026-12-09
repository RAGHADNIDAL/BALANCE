import { Pressable, Text } from '../i18n/ui';
import { signInWithGoogle } from '../services/googleSignIn';
import type { GoogleSignInButtonProps } from './GoogleSignInButton.types';

export default function GoogleSignInButton({ disabled, onCredential, onBusyChange, onError }: GoogleSignInButtonProps) {
  const handlePress = async () => {
    if (disabled) return;
    onError('');
    onBusyChange(true);
    try {
      const result = await signInWithGoogle();
      if (result.status === 'cancelled') return;
      if (result.status === 'unavailable') {
        onError('Google sign-in requires the Android development build. It is not available in Expo Go.');
      } else if (result.status === 'not_configured') {
        onError('Google sign-in setup is not finished yet.');
      } else {
        await onCredential({ idToken: result.idToken });
      }
    } catch {
      onError('Google sign in failed. Please try again.');
    } finally { onBusyChange(false); }
  };
  return <Pressable onPress={handlePress} disabled={disabled} accessibilityRole="button"
    accessibilityLabel="Continue with Google" accessibilityState={{ disabled, busy: disabled }}
    style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderColor: '#E6EADD', borderWidth: 1, opacity: disabled ? 0.5 : 1 }}>
    <Text localize={false} style={{ fontSize: 24, fontWeight: '700', color: '#4285F4' }}>G</Text>
  </Pressable>;
}
