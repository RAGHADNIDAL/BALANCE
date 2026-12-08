import { Alert, Pressable, Text, TextInput, View } from '../i18n/ui';
import { useState } from 'react';
import BalanceLogo from '../components/BalanceLogo';
import { loginUser, loginWithGoogle, registerUser } from '../services/api';
import { signInWithGoogle } from '../services/googleSignIn';
import { saveAccessToken } from '../services/tokenStorage';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';

type AuthMode = 'signup' | 'login';

type AuthScreenProps = {
  onBack: () => void;
  onContinue: () => void;
  onForgotPassword: () => void;
};

export default function AuthScreen({
  onBack,
  onContinue,
  onForgotPassword,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const isSignUp = mode === 'signup';

  const handleAuth = async () => {
    if (isLoading) return;

    setAuthError('');

    const normalizedName = fullName.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    // Validate full name when creating an account
    if (isSignUp && normalizedName.length < 2) {
      setAuthError('Please enter a name with at least 2 characters.');
      return;
    }

    // Validate email address
    if (!emailPattern.test(normalizedEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }

    // Validate password
    if (isSignUp && password.length < 8) {
      setAuthError('Password must contain at least 8 characters.');
      return;
    }

    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    setIsLoading(true);

    try {
      if (isSignUp) {
        // Create a new user account in PostgreSQL
        await registerUser({
          full_name: normalizedName,
          email: normalizedEmail,
          password,
        });
      }

      // Authenticate the user after registration or login
      const result = await loginUser({
        email: normalizedEmail,
        password,
      });

      if (!result.access_token) {
        throw new Error('Missing access token');
      }

      // Save the JWT securely on native devices
      await saveAccessToken(result.access_token);

      // Navigate only after successful authentication
      onContinue();
    } catch (error) {
      if (error instanceof Error) {
        if (error.message.includes('already exists')) {
          setAuthError('This email is already registered. Please log in.');
        } else if (error.message === 'Invalid email or password') {
          setAuthError('Incorrect email or password.');
        } else if (error.message.includes('registration details')) {
          setAuthError('Please check your registration information.');
        } else {
          setAuthError('Something went wrong. Please try again.');
        }
      } else {
        setAuthError('Unable to connect. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };
    // Continue with Google: Google gives an ID token, our backend checks it
  const handleGoogleLogin = async () => {
    if (isLoading) return;

    setAuthError('');

    try {
      const google = await signInWithGoogle();

      // The Google library is only inside a development build, not Expo Go
      if (google.status === 'unavailable') {
        Alert.alert(
          'Google Sign In',
          'Google sign in will be connected later.'
        );
        return;
      }

      if (google.status === 'not_configured') {
        Alert.alert(
          'Google Sign In',
          'Google sign in is not set up yet.'
        );
        return;
      }

      // The user closed the Google window
      if (google.status === 'cancelled') {
        return;
      }

      setIsLoading(true);

      // Send the token to our backend and get our own JWT back
      const result = await loginWithGoogle(google.idToken);

      if (!result.access_token) {
        throw new Error('Missing access token');
      }

      await saveAccessToken(result.access_token);
      onContinue();
    } catch {
      setAuthError('Google sign in failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back navigation and shared logo */}
        <View style={styles.topHeader}>
          <Pressable
            onPress={onBack}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back to welcome"
          >
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>

          <BalanceLogo
            size="medium"
            showName={true}
            showSubtitle={false}
          />
        </View>

        {/* Headline */}
        <Text style={styles.eyebrow}>WELCOME TO BALANCE</Text>

        <Text style={styles.title}>
          Your journey{'\n'}
          <Text style={styles.titleItalic}>starts here.</Text>
        </Text>

        <Text style={styles.subtitle}>
          Personalized nutrition, built around you.
        </Text>

        {/* Authentication mode */}
        <View style={styles.tabs}>
          <Pressable
            onPress={() => setMode('signup')}
            style={[styles.tab, isSignUp && styles.activeTab]}
          >
            <Text
              style={[styles.tabText, isSignUp && styles.activeTabText]}
            >
              Create Account
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setMode('login')}
            style={[styles.tab, !isSignUp && styles.activeTab]}
          >
            <Text
              style={[styles.tabText, !isSignUp && styles.activeTabText]}
            >
              Log In
            </Text>
          </Pressable>
        </View>

        {/* Form */}
        <View style={styles.formCard}>
          <Text style={styles.formTitle}>
            {isSignUp ? 'Create your account' : 'Welcome back'}
          </Text>

          <Text style={styles.formSubtitle}>
            {isSignUp
              ? 'Start creating a healthier routine today.'
              : 'Log in to continue your BALANCE journey.'}
          </Text>

          {isSignUp && (
            <View style={styles.field}>
              <Text style={styles.label}>Full name</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter your full name"
                placeholderTextColor="#91A296"
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />
            </View>
          )}

          <View style={styles.field}>
            <Text style={styles.label}>Email address</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              placeholderTextColor="#91A296"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>

            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter your password"
                placeholderTextColor="#91A296"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete={
                  isSignUp ? 'new-password' : 'current-password'
                }
              />

              <Pressable
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={10}
              >
                <Text style={styles.showPassword}>
                  {showPassword ? 'Hide' : 'Show'}
                </Text>
              </Pressable>
            </View>
          </View>

          {!isSignUp && (
            <Pressable
              style={styles.forgotPassword}
              onPress={onForgotPassword}
              hitSlop={8}
            >
              <Text style={styles.forgotText}>Forgot password?</Text>
            </Pressable>
          )}

          <Pressable
            style={styles.primaryButton}
            onPress={handleAuth}
            disabled={isLoading}
            accessibilityRole="button"
          >
            <Text style={styles.primaryButtonText}>
              {isLoading
                ? 'Please wait...'
                : isSignUp
                  ? 'Create My Account →'
                  : 'Log In →'}
            </Text>
          </Pressable>

          {authError ? (
            <Text
              style={{
                color: '#B42318',
                fontSize: 12,
                marginTop: 12,
                textAlign: 'center',
              }}
            >
              {authError}
            </Text>
          ) : null}

          {/* Social sign-in: two round buttons */}
          <View style={styles.socialSection}>
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.socialDividerText}>or continue with</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.socialRow}>
              <Pressable
                style={({ pressed }) => [
                  styles.socialCircle,
                  pressed && styles.socialPressed,
                ]}
                onPress={handleGoogleLogin}
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
              >
                <Text style={styles.googleIcon}>G</Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.socialCircle,
                  pressed && styles.socialPressed,
                ]}
                onPress={() =>
                  Alert.alert(
                    'Apple Sign In',
                    'Apple sign in will be connected later.'
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Continue with Apple"
              >
                {/* \uF8FF is the Apple logo character (shows on iPhone) */}
                <Text style={styles.appleIcon}>{'\uF8FF'}</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.disclaimer}>
            {isSignUp
              ? 'By continuing, you agree to our Terms and Privacy Policy.'
              : 'Your personalized journey is waiting for you.'}
          </Text>
        </View>

        <View style={styles.bottomRow}>
          <Text style={styles.bottomText}>
            {isSignUp
              ? 'Already have an account? '
              : "Don't have an account? "}
          </Text>

          <Pressable
            onPress={() => setMode(isSignUp ? 'login' : 'signup')}
          >
            <Text style={styles.bottomLink}>
              {isSignUp ? 'Log In' : 'Sign Up'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F2',
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 65,
    paddingBottom: 50,
  },
  eyebrow: {
    color: '#67806E',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 12,
  },
  title: {
    fontFamily: 'Georgia',
    fontSize: 39,
    lineHeight: 48,
    color: '#042217',
  },
  titleItalic: {
    fontStyle: 'italic',
  },
  subtitle: {
    color: '#64766B',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 13,
    marginBottom: 29,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#E4ECE2',
    padding: 5,
    borderRadius: 18,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderRadius: 14,
  },
  activeTab: {
    backgroundColor: '#FFFFFF',
  },
  tabText: {
    color: '#667B6C',
    fontWeight: '600',
    fontSize: 13,
  },
  activeTabText: {
    color: '#042217',
    fontWeight: '800',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EBE3',
    borderRadius: 25,
    padding: 21,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#042217',
    marginBottom: 8,
  },
  formSubtitle: {
    color: '#758678',
    fontSize: 12,
    lineHeight: 19,
    marginBottom: 23,
  },
  field: {
    marginBottom: 19,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#294C36',
    marginBottom: 9,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: '#DFE8DC',
    backgroundColor: '#FBFCFA',
    borderRadius: 14,
    paddingHorizontal: 15,
    fontSize: 14,
    color: '#042217',
  },
  passwordContainer: {
    height: 52,
    borderWidth: 1,
    borderColor: '#DFE8DC',
    backgroundColor: '#FBFCFA',
    borderRadius: 14,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    fontSize: 14,
    color: '#042217',
  },
  showPassword: {
    color: '#376748',
    fontSize: 12,
    fontWeight: '700',
    marginStart: 10,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 20,
  },
  forgotText: {
    color: '#376748',
    fontSize: 12,
    fontWeight: '700',
  },
  primaryButton: {
    backgroundColor: '#042217',
    minHeight: 54,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
  disclaimer: {
    color: '#93A196',
    fontSize: 10,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 16,
  },
  bottomRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 25,
  },
  bottomText: {
    color: '#718476',
    fontSize: 13,
  },
  bottomLink: {
    color: '#042217',
    fontSize: 13,
    fontWeight: '800',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 35,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 14,
  },
  backArrow: {
    color: '#042217',
    fontSize: 32,
    lineHeight: 36,
  },

  // Social sign-in
  socialSection: {
    marginTop: 18,
  },
  // "—— or continue with ——"
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#DFE8DC',
  },
  socialDividerText: {
    color: '#7A8A7E',
    fontSize: 12,
  },
  // two round buttons side by side
  socialRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 22,
  },
  socialCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4EBE1',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#042217',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  socialPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.95 }],
  },
  googleIcon: {
    fontSize: 24,
    fontWeight: '800',
    color: '#4285F4',
  },
  appleIcon: {
    fontSize: 26,
    color: '#000000',
  },
});