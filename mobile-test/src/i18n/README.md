# Arabic / English localization

`LanguageProvider` restores the user's choice before rendering navigation. The initial language screen appears only when no valid preference is stored. `LanguageSwitcher` changes the language immediately without remounting navigation, authentication or cart state. Web uses localStorage; native uses Expo SecureStore. Storage failures leave switching available for the current session.

## Adding copy

- Import `Text`, `TextInput`, `Pressable` and `View` from `i18n/ui` in application presentation components. Keep other React Native imports unchanged.
- Add an English source message and its reviewed Arabic translation to `catalog.ts`. The existing semantic keys in `translations.ts` remain supported by `useLanguage().t`.
- For variable messages, use an explicit full-message template in `localize.ts`; do not translate arbitrary substrings of a person's text.
- Canonical product names and descriptions are catalog keys. Adding or changing a product requires adding its Arabic copy. Unknown future content falls back to its original text.
- Use `<Text localize={false}>` for names, addresses, voice transcripts and conversation content. Never translate input `value`, request payloads, ingredient IDs, statuses, prices or stored cart data.

`ui` is a presentation boundary, not machine translation: it only translates reviewed catalog messages, defined templates and nutrition/currency units. The legacy Arabic labels in generated cards have explicit English aliases. Authored messages and historical AI responses remain in their original language; localized suggested prompts are sent in the chosen language, and the backend answers the language of the question.

## Direction

Direction is set on presentation Views, including Modal roots. Logical margins/padding mirror rows instantly without an app reload. The app deliberately disables platform-wide forced RTL because changing it requires a native restart. Email, phone and numeric inputs keep LTR writing direction. Arabic uses the system sans-serif font without Latin letter-spacing; photographs, maps and anatomical geometry are not transformed.

## Validation

Run `npm run test:i18n` and `npx tsc --noEmit`. Run the project's ESLint checks as well. Browser QA covers language selection, login, catalogue, cart preservation, checkout/review, profile, dashboard, InBody and customization in both languages. Browser testing does not replace a real Android device check.
