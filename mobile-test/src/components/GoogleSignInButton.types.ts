export type GoogleCredential = { idToken: string; nonce?: string };
export type GoogleSignInButtonProps = {
  disabled: boolean;
  onCredential: (credential: GoogleCredential) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
  onError: (message: string) => void;
};
