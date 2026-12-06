// All the texts of the app, in two languages.
// To add a text: add the key to `en`, then the same key to `ar`.
// TypeScript shows an error if a key exists in English but not in Arabic.

export type Language = 'en' | 'ar';

const en = {
  // ---- common ----
  'common.back': 'Back',
  'common.close': 'Close',
  'common.cancel': 'Cancel',
  'common.continue': 'Continue',

  // ---- language screen ----
  'language.title': 'Choose your language',
  'language.subtitle': 'You can change it later from your account menu.',
  'language.continue': 'Continue',

  // ---- account menu ----
  'menu.account': 'Account',
  'menu.myHealth': 'MY HEALTH',
  'menu.chat': 'CHAT',
  'menu.languageSection': 'LANGUAGE',
  'menu.dashboard': 'My Dashboard',
  'menu.dashboardHint': 'Calories, orders and goals',
  'menu.inbody': 'InBody analysis',
  'menu.inbodyHint': 'Scan, report and progress',
  'menu.newConversation': 'New conversation',
  'menu.logout': 'Log Out',

  // ---- welcome screen ----
  'welcome.badge': 'AI-POWERED',
  'welcome.titleLine1': 'Eat well.',
  'welcome.titleLine2': 'Feel more you.',
  'welcome.description': 'Personalized nutrition that fits your life.',
  'welcome.inspiration': 'Fresh inspiration',
  'welcome.pause': 'Pause rotation',
  'welcome.play': 'Play rotation',
  'welcome.previous': 'Previous meal',
  'welcome.next': 'Next meal',
  'welcome.orderMeals': 'Order Meals',
  'welcome.askAssistant': 'Ask AI Assistant',
  'welcome.inbody': 'InBody Analysis',
  'welcome.free': 'FREE',
  'welcome.meal1.name': 'Chicken Power Bowl',
  'welcome.meal1.sub': 'A colorful, balanced meal',
  'welcome.meal2.name': 'Kiwi Yogurt Parfait',
  'welcome.meal2.sub': 'A refreshing breakfast idea',
  'welcome.meal3.name': 'Berry Breakfast Bowl',
  'welcome.meal3.sub': 'A delicious morning choice',
  'welcome.meal4.name': 'Salmon & Vegetables',
  'welcome.meal4.sub': 'Fresh and satisfying',
  'welcome.meal5.name': 'Creamy Oatmeal',
  'welcome.meal5.sub': 'A comforting start to your day',
} as const;

export type TextKey = keyof typeof en;

const ar: Record<TextKey, string> = {
  // ---- common ----
  'common.back': 'رجوع',
  'common.close': 'إغلاق',
  'common.cancel': 'إلغاء',
  'common.continue': 'متابعة',

  // ---- language screen ----
  'language.title': 'اختر لغتك',
  'language.subtitle': 'بتقدر تغيّرها لاحقاً من قائمة حسابك.',
  'language.continue': 'متابعة',

  // ---- account menu ----
  'menu.account': 'الحساب',
  'menu.myHealth': 'صحتي',
  'menu.chat': 'المحادثة',
  'menu.languageSection': 'اللغة',
  'menu.dashboard': 'لوحتي',
  'menu.dashboardHint': 'السعرات والطلبات والأهداف',
  'menu.inbody': 'تحليل InBody',
  'menu.inbodyHint': 'الفحص والتقرير والتقدّم',
  'menu.newConversation': 'محادثة جديدة',
  'menu.logout': 'تسجيل الخروج',

  // ---- welcome screen ----
  'welcome.badge': 'مدعوم بالذكاء الاصطناعي',
  'welcome.titleLine1': 'كُل صح.',
  'welcome.titleLine2': 'وحسّ بنفسك أكتر.',
  'welcome.description': 'تغذية مخصّصة بتناسب حياتك.',
  'welcome.inspiration': 'إلهام جديد',
  'welcome.pause': 'إيقاف التبديل',
  'welcome.play': 'تشغيل التبديل',
  'welcome.previous': 'الوجبة السابقة',
  'welcome.next': 'الوجبة التالية',
  'welcome.orderMeals': 'اطلب وجباتك',
  'welcome.askAssistant': 'اسأل المساعد الذكي',
  'welcome.inbody': 'تحليل InBody',
  'welcome.free': 'مجاني',
  'welcome.meal1.name': 'بولة الدجاج بالبروتين',
  'welcome.meal1.sub': 'وجبة ملوّنة ومتوازنة',
  'welcome.meal2.name': 'بارفيه الزبادي بالكيوي',
  'welcome.meal2.sub': 'فكرة فطور منعشة',
  'welcome.meal3.name': 'بولة فطور التوت',
  'welcome.meal3.sub': 'خيار صباحي لذيذ',
  'welcome.meal4.name': 'سلمون وخضار',
  'welcome.meal4.sub': 'طازج ومُشبع',
  'welcome.meal5.name': 'شوفان كريمي',
  'welcome.meal5.sub': 'بداية مريحة ليومك',
};

export const translations: Record<Language, Record<TextKey, string>> = {
  en,
  ar,
};