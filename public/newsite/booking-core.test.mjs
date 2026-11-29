import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readNightRates, blockedNights, nearbyOpenDates, stayQuote, reservationUrl,
  soldOutNotice, rangeBlockedNotice, villaNightLabel, EXTRA_GUEST_YEN,
} from './booking-core.mjs';

test('available が無い数値の料金は空室のまま', () => {
  const { prices, unavailable } = readNightRates({ per_night: { '2026-12-10': 97500, '2026-12-11': 113750 } });
  assert.equal(prices['2026-12-10'], 97500);
  assert.deepEqual(unavailable, {});
});

test('available が per_night と並ぶとき、false の日だけ満室', () => {
  const { prices, unavailable } = readNightRates({
    propertyId: 'ao',
    per_night: { '2026-11-29': 97500, '2026-12-04': 113750, '2026-12-05': 81250 },
    available: { '2026-11-29': false, '2026-12-04': true },
    per_person_divisor: 10,
    days: 100,
  });
  assert.equal(prices['2026-11-29'], 97500);
  assert.equal(prices['2026-12-04'], 113750);
  assert.equal(prices['2026-12-05'], 81250);
  assert.equal(unavailable['2026-11-29'], true);
  assert.equal(unavailable['2026-12-04'], undefined);
  assert.equal(unavailable['2026-12-05'], undefined);
});

test('false 以外や、日付の中の available では満室にしない', () => {
  const { prices, unavailable } = readNightRates({
    per_night: { '2026-12-01': 97500, '2026-12-02': { price: 113750, available: false } },
    available: { '2026-12-01': 'false', '2026-12-03': 0, '2026-12-04': true },
  });
  assert.equal(prices['2026-12-01'], 97500);
  assert.equal(prices['2026-12-02'], undefined);
  assert.deepEqual(unavailable, {});
});

test('チェックアウト日の満室は宿泊期間に含めない', () => {
  const unavailable = { '2026-12-12': true };
  assert.deepEqual(blockedNights('2026-12-10', '2026-12-12', unavailable), []);
  assert.deepEqual(blockedNights('2026-12-10', '2026-12-13', unavailable), ['2026-12-12']);
});

test('満室日の前後の空室を案内する', () => {
  const unavailable = { '2026-12-11': true, '2026-12-12': true };
  assert.deepEqual(
    nearbyOpenDates('2026-12-11', unavailable, { today: '2026-12-01' }),
    ['2026-12-10', '2026-12-13'],
  );
});

test('6名以降の追加料金を泊数ぶん足す', () => {
  const prices = { '2026-12-10': 97500, '2026-12-11': 113750 };
  const four = stayQuote('2026-12-10', '2026-12-12', 4, prices);
  assert.equal(four.extraPeople, 0);
  assert.equal(four.total, 97500 + 113750);
  assert.equal(four.perPerson, Math.round(four.total / 4 / 100) * 100);
  const six = stayQuote('2026-12-10', '2026-12-12', 6, prices);
  assert.equal(six.extra, EXTRA_GUEST_YEN * 1 * 2);
  assert.equal(six.total, four.total + six.extra);
});

test('料金が欠けた日は総額を作らない', () => {
  const quote = stayQuote('2026-12-10', '2026-12-12', 2, { '2026-12-10': 97500 });
  assert.equal(quote.partial, true);
});

test('予約URLは日付・adults・utm を残す', () => {
  const url = new URL(reservationUrl({
    start: '2026-12-10',
    end: '2026-12-12',
    cta: 'sticky',
    guests: 6,
    attribution: { utm_source: 'tiktok', utm_medium: 'social', utm_campaign: 'profile', fbclid: 'abc' },
  }));
  assert.equal(url.searchParams.get('s'), 'tiktok');
  assert.equal(url.searchParams.get('m'), 'social');
  assert.equal(url.searchParams.get('c'), 'profile');
  assert.equal(url.searchParams.get('utm_source'), 'tiktok');
  assert.equal(url.searchParams.get('utm_medium'), 'social');
  assert.equal(url.searchParams.get('utm_campaign'), 'profile');
  assert.equal(url.searchParams.get('fbclid'), 'abc');
  assert.equal(url.searchParams.get('start_date'), '2026-12-10');
  assert.equal(url.searchParams.get('end_date'), '2026-12-12');
  assert.equal(url.searchParams.get('adults'), '6');
  assert.equal(url.searchParams.get('guests'), '6');
  assert.equal(url.searchParams.get('cta'), 'sticky_date');
  assert.equal(url.searchParams.get('p'), 'ao');
});

test('日付が無い予約リンクにも人数と流入元を付ける', () => {
  const url = new URL(reservationUrl({
    cta: 'header',
    guests: 2,
    attribution: { utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'profile' },
  }));
  assert.equal(url.searchParams.get('start_date'), null);
  assert.equal(url.searchParams.get('s'), 'instagram');
  assert.equal(url.searchParams.get('m'), 'social');
  assert.equal(url.searchParams.get('c'), 'profile');
  assert.equal(url.searchParams.get('adults'), '2');
  assert.equal(url.searchParams.get('cta'), 'header');
});

test('一棟料金の短い表示', () => {
  assert.equal(villaNightLabel(97500), '¥9.8万');
  assert.equal(villaNightLabel(100000), '¥10万');
  assert.equal(villaNightLabel(81250), '¥8.1万');
});

test('案内文に近い空室日を入れる', () => {
  assert.match(soldOutNotice('2026-12-03', ['2026-12-04']), /12月3日は満室です。近い空室は12月4日です。/);
  assert.match(rangeBlockedNotice('2026-12-10', ['2026-12-12'], ['2026-12-13']), /12月12日チェックアウトまでなら選べます/);
});
