const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, mocks = {}) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/services', file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(id => {
    assert.ok(id in mocks, `Unexpected dependency: ${id}`);
    return mocks[id];
  }, module, module.exports);
  return module.exports;
}

(async () => {
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  try {
    let added = 0;
    let script;
    globalThis.window = { crypto: globalThis.crypto, setTimeout, clearTimeout };
    globalThis.document = {
      createElement: () => (script = { remove: () => {} }),
      head: { appendChild: () => { added += 1; } },
    };
    const web = load('googleIdentity.web.ts');
    const first = web.loadGoogleIdentity();
    const second = web.loadGoogleIdentity();
    assert.equal(added, 1, 'Concurrent mounts must share one SDK request');
    const sdk = { disableAutoSelect: () => { sdk.signedOut = true; } };
    globalThis.window.google = { accounts: { id: sdk } };
    script.onload();
    assert.equal(await first, sdk);
    assert.equal(await second, sdk);
    assert.equal(await web.loadGoogleIdentity(), sdk);
    web.disableGoogleAutoSelect();
    assert.equal(sdk.signedOut, true);
    const nonce = web.createGoogleNonce();
    assert.match(nonce, /^[a-f0-9]{64}$/);
    assert.notEqual(nonce, web.createGoogleNonce());

    globalThis.window.google = { maps: {} };
    web.disableGoogleAutoSelect(); // A Maps SDK must not be mistaken for Identity Services.
    const retry = load('googleIdentity.web.ts');
    const failed = retry.loadGoogleIdentity();
    script.onerror();
    await assert.rejects(failed, /Unable to load Google/);
    const retried = retry.loadGoogleIdentity();
    globalThis.window.google = { accounts: { id: sdk } };
    script.onload();
    assert.equal(await retried, sdk);
  } finally {
    globalThis.window = previousWindow;
    globalThis.document = previousDocument;
  }

  const previousId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  try {
    const nativeMocks = {
      'react-native': { Platform: { OS: 'android' }, TurboModuleRegistry: { get: () => null } },
      './api': { getGoogleAuthConfig: async () => ({ configured: true, web_client_id: 'test.apps.googleusercontent.com' }) },
    };
    const expoGo = load('googleSignIn.ts', nativeMocks);
    assert.deepEqual(await expoGo.signInWithGoogle(), { status: 'unavailable' });
    let configured = 0;
    let signedOut = false;
    const sdk = {
      GoogleSignin: {
        configure: () => { configured += 1; }, hasPlayServices: async () => {},
        signIn: async () => ({ type: 'success', data: { idToken: 'signed-test-token' } }),
        signOut: async () => { signedOut = true; },
      },
      isSuccessResponse: response => response.type === 'success',
      isErrorWithCode: error => typeof error.code === 'string',
      statusCodes: { SIGN_IN_CANCELLED: 'cancelled', IN_PROGRESS: 'in-progress' },
    };
    nativeMocks['react-native'].TurboModuleRegistry.get = () => ({});
    nativeMocks['@react-native-google-signin/google-signin'] = sdk;
    const native = load('googleSignIn.ts', nativeMocks);
    assert.deepEqual(await native.signInWithGoogle(), { status: 'success', idToken: 'signed-test-token' });
    await native.signInWithGoogle();
    assert.equal(configured, 1);
    sdk.GoogleSignin.signIn = async () => ({ type: 'cancelled' });
    assert.deepEqual(await native.signInWithGoogle(), { status: 'cancelled' });
    sdk.GoogleSignin.signIn = async () => { throw Object.assign(new Error('cancelled'), { code: 'cancelled' }); };
    assert.deepEqual(await native.signInWithGoogle(), { status: 'cancelled' });
    await native.signOutFromGoogle();
    assert.equal(signedOut, true);
    nativeMocks['./api'].getGoogleAuthConfig = async () => ({ configured: false, web_client_id: null });
    assert.deepEqual(await load('googleSignIn.ts', nativeMocks).signInWithGoogle(), { status: 'not_configured' });
  } finally {
    if (previousId === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = previousId;
  }
  console.log('Google client checks passed: SDK loading/retry, nonce, Expo Go, native success/cancel/configuration/logout.');
})().catch(error => { console.error(error); process.exitCode = 1; });
