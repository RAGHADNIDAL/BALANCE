// Google Identity Services: public browser API only. ID tokens never enter URLs or logs.
export type GoogleIdentity = {
  initialize: (config: { client_id: string; nonce: string; auto_select: boolean; callback: (response: { credential: string }) => void }) => void;
  renderButton: (element: HTMLElement, options: { type: 'icon'; theme: 'outline'; size: 'large'; shape: 'circle'; locale: string }) => void;
  disableAutoSelect: () => void;
};
type GoogleWindow = Window & { google?: { accounts?: { id?: GoogleIdentity } } };
let scriptPromise: Promise<GoogleIdentity> | undefined;

export function loadGoogleIdentity(): Promise<GoogleIdentity> {
  const existing = (window as GoogleWindow).google?.accounts?.id;
  if (existing) return Promise.resolve(existing);
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const timeout = window.setTimeout(() => fail(), 15000);
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('Unable to load Google sign-in. Please try again.'));
    };
    script.onerror = fail;
    script.onload = () => {
      window.clearTimeout(timeout);
      const identity = (window as GoogleWindow).google?.accounts?.id;
      if (identity) resolve(identity); else fail();
    };
    document.head.appendChild(script);
  }).catch(error => { scriptPromise = undefined; throw error; });
  return scriptPromise;
}

export function createGoogleNonce(): string {
  return Array.from(window.crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function disableGoogleAutoSelect(): void {
  (window as GoogleWindow).google?.accounts?.id?.disableAutoSelect();
}
