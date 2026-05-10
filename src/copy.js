// All localized strings. Single source of truth.
// Mirrored on the frontend; keep in sync via this file.

export const LANGS = ['en', 'he', 'ar', 'fr', 'es'];

const C = {
  ack: {
    en: "Joni has it. He'll be back to you shortly.",
    he: 'ג׳וני קיבל. הוא יחזור אליך.',
    ar: 'وصلت إلى جوني. سيعود إليك قريباً.',
    fr: "Joni l'a reçu. Il revient vers vous sous peu.",
    es: 'Joni lo tiene. Volverá contigo en breve.',
  },
  err_empty_body: {
    en: 'A line or two is enough — what do you need?',
    he: 'שורה או שתיים מספיקות — מה אתה צריך?',
    ar: 'سطر أو سطران يكفيان — ما الذي تحتاجه؟',
    fr: "Une ligne ou deux suffisent — que vous faut-il ?",
    es: 'Una línea o dos bastan — ¿qué necesitas?',
  },
  err_empty_contact: {
    en: 'Joni needs a way back to you.',
    he: 'איך נחזור אליך?',
    ar: 'كيف يصل إليك جوني؟',
    fr: 'Joni a besoin de pouvoir vous joindre.',
    es: 'Joni necesita una forma de volver a ti.',
  },
  err_too_long: {
    en: 'A bit shorter, please.',
    he: 'קצת יותר קצר, בבקשה.',
    ar: 'أقصر قليلاً، من فضلك.',
    fr: 'Un peu plus court, s\'il vous plaît.',
    es: 'Un poco más breve, por favor.',
  },
  err_network: {
    en: 'The line is busy. Try again, or write to us at concierge@joniconcierge.com',
    he: 'הקו תפוס. נסה שוב, או כתוב לנו ל-concierge@joniconcierge.com',
    ar: 'الخطّ مشغول. حاوِل مرّة أخرى، أو راسلنا على concierge@joniconcierge.com',
    fr: 'La ligne est occupée. Réessayez, ou écrivez-nous à concierge@joniconcierge.com',
    es: 'La línea está ocupada. Inténtalo de nuevo o escríbenos a concierge@joniconcierge.com',
  },
  err_rate_limit: {
    en: 'Joni is reading the previous notes. Try again in a few minutes.',
    he: 'ג׳וני קורא את הפניות הקודמות. נסה שוב בעוד כמה דקות.',
    ar: 'جوني يقرأ الرسائل السابقة. حاوِل مرّة أخرى بعد دقائق.',
    fr: 'Joni relit les notes précédentes. Réessayez dans quelques minutes.',
    es: 'Joni está leyendo las notas anteriores. Inténtalo en unos minutos.',
  },
};

export function localized(key, lang) {
  const entry = C[key];
  if (!entry) return '';
  return entry[lang] || entry.en;
}

export function isLang(x) {
  return LANGS.includes(x);
}
