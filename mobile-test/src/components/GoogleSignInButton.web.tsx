import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from '../i18n/ui';
import { useLanguage } from '../i18n/LanguageContext';
import { getGoogleAuthConfig } from '../services/api';
import { createGoogleNonce, loadGoogleIdentity, type GoogleIdentity } from '../services/googleIdentity.web';
import type { GoogleSignInButtonProps } from './GoogleSignInButton.types';

export default function GoogleSignInButton(props: GoogleSignInButtonProps) {
  const { language } = useLanguage();
  const host = useRef<HTMLDivElement>(null);
  const handlers = useRef(props);
  const busy = useRef(false);
  const [identity, setIdentity] = useState<GoogleIdentity | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { handlers.current = props; }, [props]);

  useEffect(() => {
    let active = true;
    const setup = async () => {
      try {
        const server = await getGoogleAuthConfig();
        const clientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || server.web_client_id;
        if (!server.configured || !clientId) throw new Error('Google sign-in setup is not finished yet.');
        const google = await loadGoogleIdentity();
        if (!active) return;
        const nonce = createGoogleNonce();
        google.initialize({
          client_id: clientId, nonce, auto_select: false,
          callback: response => {
            if (!active || busy.current || handlers.current.disabled) return;
            if (!response.credential) { handlers.current.onError('Google sign in failed. Please try again.'); return; }
            busy.current = true;
            handlers.current.onError('');
            handlers.current.onBusyChange(true);
            void handlers.current.onCredential({ idToken: response.credential, nonce })
              .catch(() => handlers.current.onError('Google sign in failed. Please try again.'))
              .finally(() => {
                busy.current = false;
                if (active) handlers.current.onBusyChange(false);
              });
          },
        });
        setError('');
        setIdentity(google);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : 'Unable to load Google sign-in. Please try again.');
      }
    };
    void setup();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!identity || !host.current) return;
    const element = host.current;
    element.replaceChildren();
    identity.renderButton(element, { type: 'icon', theme: 'outline', size: 'large', shape: 'circle', locale: language });
    return () => { element.replaceChildren(); };
  }, [identity, language]);

  return <View style={{ width: 54, height: 54, alignItems: 'center', justifyContent: 'center' }}>
    {identity ? <div ref={host} inert={props.disabled} aria-busy={props.disabled} style={{ pointerEvents: props.disabled ? 'none' : 'auto', opacity: props.disabled ? 0.5 : 1 }} /> :
      <Pressable accessibilityRole="button" accessibilityLabel="Continue with Google" disabled={props.disabled}
        onPress={() => { if (error) props.onError(error); setAttempt(value => value + 1); }}
        style={{ width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E6EADD', backgroundColor: '#FFFFFF' }}>
        <Text localize={false} style={{ fontSize: 24, fontWeight: '700', color: '#4285F4' }}>G</Text>
      </Pressable>}
  </View>;
}
