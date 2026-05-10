// Best-effort detection. Never blocks submission. Never throws.
// Returns { services: string[], city: string|null, urgency: string|null }

// NB: \b doesn't work with Hebrew/Arabic letters in JS regex (they aren't \w),
// so we use lookarounds + Unicode-aware boundaries for non-ASCII patterns.
// Hebrew nouns commonly take attached prefixes: ב (in), ל (to), מ (from), ה (the), ו (and), ש (that), כ (as).
// Arabic uses similar attached prepositions: ف, و, ل, ب.
// We allow any number of these as a leading boundary alternative so 'bפריז' / 'bدبي' / 'lתל אביב' match.
const HE_PREFIX = '(?:[בלמהושכ]+)?';
const AR_PREFIX = '(?:[فولب]+)?';
const BND = '(?:^|[^\\p{L}\\p{N}_])';   // not a letter/digit/_ before
const BNDE = '(?=$|[^\\p{L}\\p{N}_])';   // not a letter/digit/_ after
function reU(parts) {
  // Each pattern is also allowed to be preceded by a HE/AR prefix (no break needed there).
  const wrapped = parts.map((p) => `(?:${HE_PREFIX}${AR_PREFIX}(?:${p}))`);
  return new RegExp(BND + '(?:' + wrapped.join('|') + ')' + BNDE, 'iu');
}

const SERVICE_PATTERNS = {
  restaurant: reU([
    'restaurant', 'table', 'reservation', 'réserver', 'reserva', 'book a table',
    'dinner', 'dîner', 'déjeuner', 'lunch', 'brunch', 'cena',
    'מסעדה', 'שולחן', 'לסגור שולחן', 'לקבוע',
    'عشاء', 'غداء', 'طاولة', 'حجز', 'مطعم',
  ]),
  flowers: reU([
    'flower', 'flowers', 'bouquet', 'roses?',
    'זרי?ם?', 'פרח', 'פרחים', 'ורד', 'ורדים',
    'fleur', 'fleurs', 'flor', 'flores',
    'زهر', 'ورد', 'باقة', 'أزهار',
  ]),
  driver: reU([
    'driver', 'chauffeur', 'car service', 'limo', 'limousine', 'mercedes', 'rolls',
    'chofer', 'conductor',
    'נהג', 'נהגת', 'מרצדס',
    'سائق', 'سائق خاص', 'مرسيدس',
  ]),
  yacht: reU([
    'yacht', 'sailing', 'charter', 'sailboat', 'speedboat',
    'יאכטה', 'סירה',
    'سفينة', 'يخت',
    'bateau', 'barco', 'crucero',
  ]),
  jet: reU([
    'jet', 'private plane', 'private jet', 'avion privé', 'jet privé', 'avión privado',
    'helicopter', 'helicoptero', 'hélicoptère',
    'מטוס פרטי', 'מסוק',
    'طائرة خاصة', 'مروحية',
  ]),
  hotel: reU([
    'hotel', 'hôtel', 'suite', 'penthouse', 'room',
    'מלון', 'סוויטה',
    'فندق', 'جناح',
  ]),
  driver_full_day: reU([
    'full day', 'all day',
    'כל היום', 'לכל היום',
    'toute la journée', 'el día completo', 'toda la mañana',
    'طوال اليوم', 'لليوم بأكمله',
  ]),
  private_chef: reU([
    'private chef', 'chef privé', 'chef privado',
    'שף פרטי',
    'طاهٍ خاص', 'طاهي خاص',
  ]),
  nightlife: reU([
    'club', 'nightclub', 'bottle service', 'VIP table',
    'club nocturno', 'boîte de nuit',
    'מועדון', 'נייטלייף',
    'نادي', 'حياة ليلية',
  ]),
  shopping: reU([
    'shopping', 'stylist', 'personal shopper',
    'קניות', 'מעצב', 'סטייליסט',
    'تسوّق', 'مصمم',
    'achats', 'compras',
  ]),
  spa: reU([
    'spa', 'massage', 'wellness', 'hammam',
    'מסאז', 'טיפול', 'ספא',
    'سبا', 'تدليك',
  ]),
  experience: reU([
    'tour', 'experience', 'excursion', 'excursión',
    'חוויה', 'טיול',
    'تجربة', 'جولة',
  ]),
  gift: reU([
    'gift', 'present', 'cadeau', 'regalo',
    'מתנה',
    'هدية',
  ]),
};

const CITY_PATTERNS = {
  paris:        reU(['paris', 'פריז', 'باريس', 'پاریس']),
  monaco:       reU(['monaco', 'monte\\s*carlo', 'מונקו', 'موناكو']),
  dubai:        reU(['dubai', 'dubaï', 'דובאי', 'دبي', 'دبيّ']),
  miami:        reU(['miami', 'מיאמי', 'ميامي']),
  milano:       reU(['milan', 'milano', 'מילאנו', 'ميلانو']),
  roma:         reU(['rome', 'roma', 'רומא', 'روما']),
  'tel-aviv':   reU(['tel\\s*aviv', 'תל[\\s־-]?אביב', 'تل أبيب']),
  mykonos:      reU(['mykonos', 'מיקונוס', 'ميكونوس']),
  santorini:    reU(['santorini', 'סנטוריני', 'سانتوريني']),
};

const URGENCY_PATTERNS = [
  { kind: 'asap',      re: reU(['now', 'asap', 'right now', 'immediately', 'tout de suite', 'inmediatamente', 'מיד', 'עכשיו', 'الآن', 'على الفور']) },
  { kind: 'today',     re: reU(['today', 'tonight', 'ce soir', "aujourd'hui", 'aujourd’hui', 'hoy', 'esta noche', 'הערב', 'היום', 'اليوم', 'الليلة']) },
  { kind: 'tomorrow',  re: reU(['tomorrow', 'demain', 'mañana', 'מחר', 'غدا', 'غداً']) },
  { kind: 'this_week', re: reU(['this week', 'cette semaine', 'esta semana', 'weekend', 'השבוע', "סופ''?ש", 'هذا الأسبوع', 'fin de semana']) },
];

export function regexDetect(body) {
  const services = [];
  for (const [name, re] of Object.entries(SERVICE_PATTERNS)) {
    if (re.test(body)) services.push(name);
  }
  let city = null;
  for (const [name, re] of Object.entries(CITY_PATTERNS)) {
    if (re.test(body)) { city = name; break; }
  }
  let urgency = null;
  for (const u of URGENCY_PATTERNS) {
    if (u.re.test(body)) { urgency = u.kind; break; }
  }
  return { services, city, urgency };
}

// Optional LLM enrichment via OpenRouter. Returns null if missing key, error, or timeout.
// Cap: caller controls budget by setting OPENROUTER_API_KEY conditionally.
export async function llmEnrich(body, language) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  const model = process.env.NLU_MODEL || 'anthropic/claude-3.5-haiku';
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
        'HTTP-Referer': 'https://joniconcierge.com',
        'X-Title': 'Joni Concierge NLU',
      },
      body: JSON.stringify({
        model,
        max_tokens: 200,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content:
              'You are a NLU classifier for a luxury concierge. Read the request and return ONLY a compact JSON object with keys: services (array of: restaurant, flowers, driver, yacht, jet, hotel, private_chef, nightlife, shopping, spa, experience, gift, other), city (one of: paris, monaco, dubai, miami, milano, roma, tel-aviv, mykonos, santorini, or null), urgency (one of: asap, today, tomorrow, this_week, flexible, null). Return JSON only.',
          },
          { role: 'user', content: `Language: ${language}\nRequest:\n${body}` },
        ],
      }),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const txt = j.choices?.[0]?.message?.content?.trim();
    if (!txt) return null;
    const cleaned = txt.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed.services)) return null;
    return parsed;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function detect(body, language) {
  const r = regexDetect(body);
  // Run LLM in parallel-style (await) if key present; merge.
  const llm = await llmEnrich(body, language).catch(() => null);
  if (!llm) return r;
  const services = Array.from(new Set([...(r.services || []), ...(llm.services || [])]));
  return {
    services,
    city: r.city || llm.city || null,
    urgency: r.urgency || llm.urgency || null,
  };
}
