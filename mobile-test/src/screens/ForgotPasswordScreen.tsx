import { Pressable, Text, TextInput, View } from '../i18n/ui';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';
import BalanceLogo from '../components/BalanceLogo';
import { forgotPassword, resetPassword } from '../services/api';

type Props = {
  onBack: () => void; // back to the login screen
  onDone: () => void; // password changed: go to login
};

const RESEND_SECONDS = 60; // same as the backend limit

export default function ForgotPasswordScreen({ onBack, onDone }: Props) {
  // Step 1 = enter email, step 2 = enter code + new password
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Count down so the user cannot ask for a new code too early
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const normalizedEmail = email.trim().toLowerCase();

  // Step 1: ask the server to email the code
  const handleSendCode = async () => {
    if (isLoading) return;
    setError('');
    setSuccess('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setIsLoading(true);
    try {
      await forgotPassword(normalizedEmail);
      setStep(2);
      setSecondsLeft(RESEND_SECONDS);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setIsLoading(false);
    }
  };

  // Resend the code (only after the countdown)
  const handleResend = async () => {
    if (isLoading || secondsLeft > 0) return;
    setError('');
    setSuccess('');
    setIsLoading(true);
    try {
      await forgotPassword(normalizedEmail);
      setSecondsLeft(RESEND_SECONDS);
      setSuccess('A new code was sent if the email is registered.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: send the code + the new password
  const handleReset = async () => {
    if (isLoading) return;
    setError('');
    setSuccess('');

    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must contain at least 8 characters.');
      return;
    }

    setIsLoading(true);
    try {
      await resetPassword(normalizedEmail, code, newPassword);
      setSuccess('Password changed. You can log in now.');
      // Short pause so the user can read the message
      setTimeout(onDone, 1200);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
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
        <View style={styles.topHeader}>
          <Pressable
            onPress={step === 1 ? onBack : () => setStep(1)}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Text style={styles.backArrow}>‹</Text>
          </Pressable>
          <BalanceLogo size="medium" showName={true} showSubtitle={false} />
        </View>

        <Text style={styles.title}>
          {step === 1 ? 'Forgot your\npassword?' : 'Check your\nemail'}
        </Text>
        <Text style={styles.subtitle}>
          {step === 1
            ? "Enter your email and we'll send you a 6-digit code."
            : `If ${normalizedEmail} is registered, we sent a 6-digit code. It expires in 10 minutes.`}
        </Text>

        <View style={styles.formCard}>
          {step === 1 ? (
            <>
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

              <Pressable
                style={styles.primaryButton}
                onPress={handleSendCode}
                disabled={isLoading}
              >
                <Text style={styles.primaryButtonText}>
                  {isLoading ? 'Please wait...' : 'Send code →'}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.label}>6-digit code</Text>
              <TextInput
                style={[styles.input, styles.codeInput]}
                placeholder="000000"
                placeholderTextColor="#91A296"
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
                keyboardType="number-pad"
                maxLength={6}
              />

              <Text style={[styles.label, { marginTop: 18 }]}>
                New password
              </Text>
              <View style={styles.passwordContainer}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="At least 8 characters"
                  placeholderTextColor="#91A296"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="new-password"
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

              <Pressable
                style={styles.primaryButton}
                onPress={handleReset}
                disabled={isLoading}
              >
                <Text style={styles.primaryButtonText}>
                  {isLoading ? 'Please wait...' : 'Change password →'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleResend}
                disabled={secondsLeft > 0 || isLoading}
                style={styles.resend}
              >
                <Text
                  style={[
                    styles.resendText,
                    secondsLeft > 0 && { color: '#93A196' },
                  ]}
                >
                  {secondsLeft > 0
                    ? `Send a new code in ${secondsLeft}s`
                    : 'Send a new code'}
                </Text>
              </Pressable>
            </>
          )}

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {success ? <Text style={styles.success}>{success}</Text> : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8F2' },
  content: { paddingHorizontal: 24, paddingTop: 65, paddingBottom: 50 },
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
  backArrow: { color: '#042217', fontSize: 32, lineHeight: 36 },
  title: {
    fontFamily: 'Georgia',
    fontSize: 36,
    lineHeight: 44,
    color: '#042217',
  },
  subtitle: {
    color: '#64766B',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 13,
    marginBottom: 26,
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6EBE3',
    borderRadius: 25,
    padding: 21,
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
  codeInput: {
    fontSize: 22,
    letterSpacing: 8,
    textAlign: 'center',
    fontWeight: '700',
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
  passwordInput: { flex: 1, fontSize: 14, color: '#042217' },
  showPassword: {
    color: '#376748',
    fontSize: 12,
    fontWeight: '700',
    marginStart: 10,
  },
  primaryButton: {
    backgroundColor: '#042217',
    minHeight: 54,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  resend: { alignSelf: 'center', marginTop: 16 },
  resendText: { color: '#376748', fontSize: 12, fontWeight: '700' },
  error: {
    color: '#B42318',
    fontSize: 12,
    marginTop: 14,
    textAlign: 'center',
  },
  success: {
    color: '#376748',
    fontSize: 12,
    marginTop: 14,
    textAlign: 'center',
  },
});