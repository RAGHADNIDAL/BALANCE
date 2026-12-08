import { messages } from './catalog';
import { translations, type Language } from './translations';

let activeLanguage: Language = 'en';
export function setActiveLanguage(language: Language) { activeLanguage = language; }
export function getActiveLanguage(): Language { return activeLanguage; }
const arabic: Record<string, string> = { ...messages };
for (const key of Object.keys(translations.en) as (keyof typeof translations.en)[]) {
  arabic[translations.en[key]] = translations.ar[key];
}

/** Only catalogued UI messages are translated. Unknown API content is preserved.
 * Never use this for editable values, user names, addresses, or conversation text.
 */
export function localize(text: string, language: Language = activeLanguage): string {
  if (!text.trim()) return text;
  const legacy: Record<string, string> = {
    'أضف للسلة': 'Add to cart', 'تخصيص': 'Customize', 'السعرات': 'Calories',
    'البروتين': 'Protein', 'الكربوهيدرات': 'Carbs', 'الدهون': 'Fat', 'المكونات': 'Ingredients',
  };
  const canonical = legacy[text.trim()] ?? text;
  if (language === 'en') return canonical;
  text = canonical;
  const key = text.trim().replace(/\s+/g, ' ');
  if (key.endsWith(' (Custom)')) return `${localize(key.slice(0, -9), language)} (مخصّص)`;
  const translated = arabic[key];
  if (translated) return text.replace(text.trim(), translated);
  const patterns: [RegExp, (...values: string[]) => string][] = [
    [/^Your goal: (.+)\. Tell me a little more about your food preferences\.$/, goal => `هدفك: ${localize(goal, language)}. أخبرني أكثر عن تفضيلاتك الغذائية.`],
    [/^([+-]?\d+) vs last week$/, value => `${value} مقارنة بالأسبوع الماضي`],
    [/^Order #(\d+)$/, id => `طلب #${id}`],
    [/^Open cart, (\d+) items$/, count => `افتح السلة، عدد الأصناف: ${count}`],
    [/^Show (.+)$/, name => `اعرض ${localize(name, language)}`],
    [/^Add (.+) to cart$/, name => `أضف ${localize(name, language)} إلى السلة`],
    [/^Send a new code in (\d+)s$/, seconds => `إرسال رمز جديد بعد ${seconds} ثانية`],
    [/^If (.+) is registered, we sent a 6-digit code. It expires in 10 minutes\.$/, email => `إذا كان ${email} مسجّلاً، فقد أرسلنا رمزاً من 6 أرقام صالحاً لمدة 10 دقائق.`],
    [/^Name: (.+)$/, name => `الاسم: ${name}`],
    [/^Rider phone: (.+)$/, phone => `رقم المندوب: ${phone}`],
    [/^\+(\d+) more$/, count => `و${count} أخرى`],
    [/^· (\d+) days since your last scan$/, count => `· الأيام منذ الفحص السابق: ${count}`],
    [/^(.+) has been added to your cart\.$/, name => `أُضيفت ${localize(name, language)} إلى سلّتك.`],
  ];
  for (const [pattern, format] of patterns) {
    const match = key.match(pattern);
    if (match) return text.replace(text.trim(), format(...match.slice(1)));
  }
  // Display suffixes are intentionally scoped; IDs, API payloads and stored values stay canonical.
  return text.replace(/\bJOD\b/g, 'د.أ').replace(/\bkcal\b/g, 'سعرة')
    .replace(/\bkg\b/g, 'كغ').replace(/(\d)g\b/g, '$1 غ').replace(/\bg\b/g, 'غ').replace(/\bprotein\b/g, 'بروتين').replace(/\bcarbs\b/g, 'كربوهيدرات').replace(/\bfat\b/g, 'دهون')
    .replace(/\s\(Custom\)$/, ' (مخصّص)');
}
