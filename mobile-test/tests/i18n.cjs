const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Evaluate the small platform-independent modules without a device or extra test dependencies.
function load(file, mocks = {}, cache = new Map()) {
  file = path.resolve(__dirname, '../src/i18n', file);
  if (cache.has(file)) return cache.get(file);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} }; cache.set(file, module.exports);
  const requireLocal = id => id in mocks ? mocks[id] : load(path.resolve(path.dirname(file), id + '.ts'), mocks, cache);
  new Function('require', 'module', 'exports', code)(requireLocal, module, module.exports);
  cache.set(file, module.exports);
  return module.exports;
}

(async () => {
  const { localize, setActiveLanguage, getActiveLanguage } = load('localize.ts');
  assert.equal(localize('My Cart', 'ar'), 'سلّتي');
  assert.equal(localize('My Cart', 'en'), 'My Cart');
  assert.equal(localize('  My Cart  ', 'ar'), '  سلّتي  ');
  assert.equal(localize('Order #27', 'ar'), 'طلب #27');
  assert.match(localize('Send a new code in 30s', 'ar'), /30/);
  assert.match(localize('16g protein', 'ar'), /^16 غ بروتين$/);
  assert.equal(localize('BREAKFAST', 'ar'), 'الفطور');
  assert.equal(localize('36g carbs', 'ar'), '36 غ كربوهيدرات');
  assert.match(localize('Your goal: Build muscle. Tell me a little more about your food preferences.', 'ar'), /بناء العضلات/);
  assert.match(localize('Avocado Egg Toast (Custom)', 'ar'), /توست.*مخصّص/);
  assert.equal(localize('أضف للسلة', 'en'), 'Add to cart');
  assert.equal(localize('Unknown future product', 'ar'), 'Unknown future product');
  assert.equal(localize('qa@example.com', 'ar'), 'qa@example.com');
  assert.equal(localize('0791234567', 'ar'), '0791234567');
  assert.equal(localize('4.50 JOD', 'ar'), '4.50 د.أ');
  setActiveLanguage('ar'); assert.equal(getActiveLanguage(), 'ar');
  assert.equal(localize('Password'), 'كلمة المرور');
  setActiveLanguage('en'); assert.equal(localize('Password'), 'Password');

  const { messages } = load('catalog.ts');
  const { translations } = load('translations.ts');
  assert.deepEqual(Object.keys(translations.en).sort(), Object.keys(translations.ar).sort());
  for (const [key, translation] of Object.entries(messages)) {
    assert.ok(translation.trim(), `Empty translation: ${key}`);
    assert.ok(!translation.includes('\ufffd'), `Broken UTF-8: ${key}`);
    assert.ok(/[\u0600-\u06ff]/.test(translation), `Missing Arabic: ${key}`);
    assert.equal(localize(key, 'en'), key);
    assert.notEqual(localize(key, 'ar'), key);
  }

  const values = new Map();
  const previousStorage = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }});
  try {
    const web = load('languageStorage.ts', { 'react-native': { Platform: { OS: 'web' } }, 'expo-secure-store': {} });
    assert.equal(await web.getSavedLanguage(), null);
    await web.saveLanguage('ar'); assert.equal(await web.getSavedLanguage(), 'ar');
    await web.saveLanguage('en'); assert.equal(await web.getSavedLanguage(), 'en');
    values.set('balance_language', 'unsupported'); assert.equal(await web.getSavedLanguage(), null);
    let nativeValue = null;
    const native = load('languageStorage.ts', { 'react-native': { Platform: { OS: 'android' } }, 'expo-secure-store': {
      getItemAsync: async () => nativeValue, setItemAsync: async (_, value) => { nativeValue = value; },
    }});
    await native.saveLanguage('ar'); assert.equal(await native.getSavedLanguage(), 'ar');
    const denied = load('languageStorage.ts', { 'react-native': { Platform: { OS: 'android' } }, 'expo-secure-store': {
      getItemAsync: async () => { throw new Error('Unavailable'); },
      setItemAsync: async () => { throw new Error('Unavailable'); },
    }});
    assert.equal(await denied.getSavedLanguage(), null);
    await assert.doesNotReject(denied.saveLanguage('ar'));
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: previousStorage });
  }
  console.log(`Localization checks passed: ${Object.keys(messages).length} catalog messages; EN/AR, templates, units, fallbacks, web/Android storage.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
