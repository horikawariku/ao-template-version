export const BOOKING_BASE = 'https://redirect-tracker-eta.vercel.app/api/redirect?p=ao&s=direct';
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid'];
// Airhostの料金プランは基本料金が5名まで。6名以降は1名・1泊あたりこの額。
export const BASE_GUESTS = 5;
export const EXTRA_GUEST_YEN = 5500;
export const MIN_GUESTS = 1;
export const MAX_GUESTS = 10;
export const DEFAULT_GUESTS = 2;

export const localDateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export const dayValue = key => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return NaN;
  const [y, m, d] = key.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d);
  const date = new Date(utc);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? utc : NaN;
};
export const nightsBetween = (start, end) => Math.round((dayValue(end) - dayValue(start)) / 86400000);
export function addDays(key, days) {
  const base = dayValue(key);
  if (Number.isNaN(base)) return '';
  const date = new Date(base + days * 86400000);
  return localDateKey(new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}
export function formatJaMonthDay(key) {
  const [, month, date] = key.split('-').map(Number);
  return `${month}月${date}日`;
}
export function formatYen(amount) {
  return `¥${Math.round(amount).toLocaleString('ja-JP')}`;
}
export function villaNightLabel(total) {
  if (typeof total !== 'number' || !(total > 0)) return '';
  if (total >= 10000) {
    const man = Math.round(total / 1000) / 10;
    const text = Number.isInteger(man) ? String(man) : man.toFixed(1);
    return `¥${text}万`;
  }
  return formatYen(total);
}

/**
 * /api/rates/ao の料金と空室を読む。
 * per_night は日付→金額のまま。空室は並列表 available[日付] === false のときだけ満室。
 * available が無い、またはその日付のキーが無いときは空室（今の応答との互換）。
 */
export function readNightRates(data) {
  const prices = {};
  const unavailable = {};
  const perNight = data?.per_night;
  if (perNight && typeof perNight === 'object' && !Array.isArray(perNight)) {
    for (const [date, value] of Object.entries(perNight)) {
      if (typeof value === 'number' && value > 0) prices[date] = value;
    }
  }
  const available = data?.available;
  if (available && typeof available === 'object' && !Array.isArray(available)) {
    for (const [date, value] of Object.entries(available)) {
      if (value === false) unavailable[date] = true;
    }
  }
  return { prices, unavailable };
}

/** 宿泊する夜（チェックイン当日以上、チェックアウト当日未満）のうち満室の日。 */
export function blockedNights(start, end, unavailable) {
  const nights = nightsBetween(start, end);
  if (!(nights > 0)) return [];
  const blocked = [];
  for (let i = 0; i < nights; i++) {
    const key = addDays(start, i);
    if (unavailable?.[key]) blocked.push(key);
  }
  return blocked;
}

/** 満室日の前後で、今日以降の近い空室日。手前と先を1日ずつ。 */
export function nearbyOpenDates(key, unavailable, { today, horizonDays = 120 } = {}) {
  const found = [];
  let before = '';
  let after = '';
  for (let i = 1; i <= horizonDays && (!before || !after); i++) {
    const prev = addDays(key, -i);
    const next = addDays(key, i);
    if (!before && prev && prev >= today && !unavailable?.[prev]) before = prev;
    if (!after && next && (!today || next >= today) && !unavailable?.[next]) after = next;
  }
  if (before) found.push(before);
  if (after) found.push(after);
  return found;
}

export function soldOutNotice(key, nearby) {
  const when = formatJaMonthDay(key);
  const alt = (nearby || []).map(formatJaMonthDay);
  if (!alt.length) return `${when}は満室です。近い空室日は見つかりませんでした。`;
  return `${when}は満室です。近い空室は${alt.join('、')}です。`;
}

export function rangeBlockedNotice(start, blocked, nearby) {
  const days = blocked.map(formatJaMonthDay).join('、');
  const first = blocked[0];
  const checkout = first > start ? `${formatJaMonthDay(first)}チェックアウトまでなら選べます。` : '';
  const alt = (nearby || []).map(formatJaMonthDay);
  const near = alt.length ? `近い空室は${alt.join('、')}です。` : '';
  return `選んだ期間に満室の日（${days}）が含まれます。${checkout}${near}`;
}

export function stayQuote(start, end, guests, prices) {
  const nights = nightsBetween(start, end);
  const headcount = Number(guests);
  if (!(nights > 0) || !(headcount >= 1)) return null;
  let base = 0;
  let known = 0;
  for (let i = 0; i < nights; i++) {
    const price = prices?.[addDays(start, i)];
    if (typeof price === 'number' && price > 0) { base += price; known += 1; }
  }
  if (known !== nights) return { nights, guests: headcount, partial: true, known };
  const extraPeople = Math.max(0, headcount - BASE_GUESTS);
  const extra = extraPeople * EXTRA_GUEST_YEN * nights;
  const total = base + extra;
  const perPerson = Math.round(total / headcount / 100) * 100;
  return { nights, guests: headcount, partial: false, base, extra, extraPeople, total, perPerson };
}

export function mergeAttribution(previous, query) {
  const clean = {};
  UTM_KEYS.forEach(key => {
    if (typeof previous?.[key] === 'string' && previous[key]) clean[key] = previous[key];
    const current = query.get(key);
    if (current) clean[key] = current;
  });
  return clean;
}
export function reservationUrl({ start = '', end = '', cta = 'sticky', guests = 0, attribution = {} } = {}) {
  const url = new URL(BOOKING_BASE);
  // redirect-tracker は s / m / c を utm_source / utm_medium / utm_campaign に組み直す。
  if (attribution.utm_source) url.searchParams.set('s', attribution.utm_source);
  if (attribution.utm_medium) url.searchParams.set('m', attribution.utm_medium);
  if (attribution.utm_campaign) url.searchParams.set('c', attribution.utm_campaign);
  if (attribution.fbclid) url.searchParams.set('fbclid', attribution.fbclid);
  UTM_KEYS.forEach(key => {
    if (attribution[key]) url.searchParams.set(key, attribution[key]);
  });
  const dated = nightsBetween(start, end) > 0;
  url.searchParams.set('cta', dated ? `${cta}_date` : cta);
  if (dated) {
    url.searchParams.set('start_date', start);
    url.searchParams.set('end_date', end);
  }
  const headcount = Number(guests);
  if (Number.isInteger(headcount) && headcount >= MIN_GUESTS && headcount <= MAX_GUESTS) {
    // 施設詳細ページは adults を読む。tracker は guests を転送するため、同じ人数を両方付ける。
    url.searchParams.set('adults', String(headcount));
    url.searchParams.set('guests', String(headcount));
  }
  return url.toString();
}
