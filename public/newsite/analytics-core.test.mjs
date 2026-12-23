import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SITE_VERSION,
  resolveTrackingGate,
  collectAttribution,
  scrollPercent,
  reachedMilestones,
  buildEvent,
  isTestTraffic,
  readVisitorId,
  CLARITY_PROJECT_ID,
} from './analytics-core.mjs';

test('本番ホストかつ通常訪問だけ GA4 と Vercel に送る', () => {
  const gate = resolveTrackingGate({
    hostname: 'saunavilla-ao.vercel.app',
    search: '?utm_content=link_in_bio',
    webdriver: false,
    userAgent: 'Mozilla/5.0',
  });
  assert.equal(gate.sendGa4, true);
  assert.equal(gate.sendVercel, true);
  assert.equal(gate.assemble, true);
});

test('プレビューでは組み立てるが本番GA4へは送らない', () => {
  const gate = resolveTrackingGate({
    hostname: 'saunavilla-abc123-horikawarikus-projects.vercel.app',
    search: '',
    webdriver: false,
    userAgent: 'Mozilla/5.0',
  });
  assert.equal(gate.preview, true);
  assert.equal(gate.sendGa4, false);
  assert.equal(gate.sendVercel, false);
  assert.equal(gate.assemble, true);
});

test('s=test では計測を送らず組み立てもしない', () => {
  assert.equal(isTestTraffic('?s=test&utm_source=instagram'), true);
  const gate = resolveTrackingGate({
    hostname: 'saunavilla-ao.vercel.app',
    search: '?s=test',
    webdriver: false,
    userAgent: 'Mozilla/5.0',
  });
  assert.equal(gate.sendGa4, false);
  assert.equal(gate.assemble, false);
});

test('自動操作ブラウザは除外する', () => {
  const gate = resolveTrackingGate({
    hostname: 'saunavilla-ao.vercel.app',
    search: '',
    webdriver: true,
    userAgent: 'Mozilla/5.0',
  });
  assert.equal(gate.automated, true);
  assert.equal(gate.sendGa4, false);
  assert.equal(gate.assemble, true);
});

test('utm と link_in_bio とサイト版をイベントに載せる', () => {
  const attribution = collectAttribution({
    search: '?utm_source=instagram&utm_medium=social&utm_campaign=profile&utm_content=link_in_bio',
    cookie: '',
  });
  assert.equal(attribution.link_in_bio, '1');
  const event = buildEvent('cta_click', {
    pagePath: '/',
    pageTitle: 'サウナヴィラ 碧',
    attribution,
  }, { cta_id: 'sticky' });
  assert.equal(event.params.site_version, SITE_VERSION);
  assert.equal(event.params.utm_content, 'link_in_bio');
  assert.equal(event.params.cta_id, 'sticky');
});

test('Cookie の utm をURLが無いときに使う', () => {
  const attribution = collectAttribution({
    search: '',
    cookie: `ao_utm=${encodeURIComponent(JSON.stringify({ utm_source: 'tiktok', utm_content: 'ad' }))}`,
  });
  assert.equal(attribution.utm_source, 'tiktok');
  assert.equal(attribution.link_in_bio, '0');
});

test('独自トラッカーの visitor_id を Cookie から読む', () => {
  assert.equal(readVisitorId('foo=1; _rt_site_vid=abc-123; bar=2'), 'abc-123');
  assert.equal(readVisitorId(''), '');
  const event = buildEvent('reserve_click', {
    pagePath: '/',
    pageTitle: 'AO',
    attribution: {},
    visitorId: 'abc-123',
  }, { link_url: 'https://redirect-tracker-eta.vercel.app/api/redirect?p=ao' });
  assert.equal(event.params.visitor_id, 'abc-123');
});

test('Clarity のプロジェクトIDは碧用', () => {
  assert.equal(CLARITY_PROJECT_ID, 'zxbqh8ltm1');
});

test('スクロール到達率とマイルストーン', () => {
  assert.equal(scrollPercent({ scrollY: 0, innerHeight: 800, scrollHeight: 3200 }), 25);
  assert.deepEqual(reachedMilestones(76, [25, 50]), [75]);
  assert.deepEqual(reachedMilestones(100, [25, 50, 75, 90]), [100]);
});
