import { disableGoogleAutoSelect } from './googleIdentity.web';
export async function signOutFromGoogle(): Promise<void> {
  disableGoogleAutoSelect();
}
