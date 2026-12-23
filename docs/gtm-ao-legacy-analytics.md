# 旧サイト（ao.kyotoya-alps.net）向け GTM カスタムHTML

この文書は、WordPress の旧公式サイトへ、現行サイトと同じ行動イベントを載せるための控えです。**GTM コンテナ GTM-WGTKFTTX は、この変更では触っていません。** 貼る作業は、計測を旧サイトでも揃えると決めたときに行います。

## 貼り方

1. GTM で「カスタム HTML」タグを新規作成する。
2. 下のスクリプトを、`<script>` ごと貼る。
3. トリガーは「All Pages」（ページビュー）。
4. ホスト名が `ao.kyotoya-alps.net` または `www.ao.kyotoya-alps.net` 以外では、スクリプト自身が何もしない。
5. 予約リンク（`redirect-tracker-eta.vercel.app/api/redirect`）の URL は書き換えない。既存の `click_id` / Airhost 側の予約完了突合はそのまま。

GA4 測定 ID は現行サイトと同じ `G-21WD5RYR4M` です。ページビューは既存 GTM に任せ、このタグは `send_page_view: false` でカスタムイベントだけ送ります。

`s=test` の URL、自動操作ブラウザでは送りません。Microsoft Clarity も同じ条件で、プロジェクト ID `zxbqh8ltm1` を読み込みます。

## イベント定義

現行サイトの `public/newsite/analytics.js` と同じ名前・同じ意味です。旧サイトに無い操作（予約ダイアログ、ヒーローカルーセル）は、近い操作へ対応づけています。

| イベント名 | いつ送るか | 主なパラメータ |
| --- | --- | --- |
| `page_context` | 計測開始時 | `site_version=ao-legacy-wp`, utm, `visitor_id`, `link_in_bio` |
| `visible_engagement` | タブ非表示・離脱時。表示中の秒だけ | `engagement_seconds`, `engagement_seconds_total`, `exit_type`, `bounce` |
| `scroll_depth` | 25/50/75/90/100% 到達時と離脱時 | `max_scroll_percent`, `is_final` |
| `section_engagement` | 離脱時。各セクションが見えていた秒 | `section_id`, `visible_seconds` |
| `cta_click` | 公式予約ボタン | `cta_id`（`bnav` / `nav`） |
| `booking_open` | 公式予約ボタン（旧サイトはダイアログが無いので、予約画面へ進む操作） | `cta_id`, `booking_dialog=external` |
| `reserve_click` | 公式予約リンク | `link_url`, `visitor_id` |
| `gallery_interact` | ギャラリーのサムネイル操作 | `action=open`, `photo_index` |
| `floor_plan_select` | 間取り図の場所 | `floor_spot` |
| `faq_open` | よくある質問の項目 | `faq_question` |
| `outbound_click` | Airbnb・Instagram など外部リンク | `link_url` |

共通パラメータ: `site_version`, `page_path`, `page_title`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `link_in_bio`（`utm_content=link_in_bio` なら `1`）, `visitor_id`（Cookie `_rt_site_vid` があるとき）。

旧サイトは GTM-WGTKFTTX から `https://redirect-tracker-eta.vercel.app/api/site-tracker-js` を読み込んでいます。`visitor_id` は Cookie `_rt_site_vid` があるときに付きます。この控えは GTM を変更しません。

## 貼り付け用スクリプト

```html
<script>
(function () {
  var HOSTS = { 'ao.kyotoya-alps.net': 1, 'www.ao.kyotoya-alps.net': 1 };
  if (!HOSTS[location.hostname]) return;
  if (new URLSearchParams(location.search).get('s') === 'test') return;
  if (navigator.webdriver) return;
  if (/HeadlessChrome|Playwright|puppeteer|PhantomJS|Chrome-Lighthouse/i.test(navigator.userAgent || '')) return;
  if (window.__aoLegacyAnalytics) return;
  window.__aoLegacyAnalytics = true;

  if (!window.clarity) {
    window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    var clarityScript = document.createElement('script');
    clarityScript.async = true;
    clarityScript.src = 'https://www.clarity.ms/tag/zxbqh8ltm1';
    document.head.appendChild(clarityScript);
  }

  var GA_ID = 'G-21WD5RYR4M';
  var SITE_VERSION = 'ao-legacy-wp';
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  var SECTION_IDS = ['hero', 'introduction', 'concept', 'sauna', 'traditional-japanese-house', 'location', 'additional-information', 'gallery'];

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  if (!document.querySelector('script[src*="gtag/js?id=' + GA_ID + '"]')) {
    var g = document.createElement('script');
    g.async = true;
    g.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(g);
  }
  gtag('js', new Date());
  gtag('config', GA_ID, { send_page_view: false });

  function cookie(name) {
    var parts = document.cookie.split('; ');
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].indexOf(name + '=') === 0) {
        try { return decodeURIComponent(parts[i].slice(name.length + 1)); }
        catch (e) { return parts[i].slice(name.length + 1); }
      }
    }
    return '';
  }

  function attribution() {
    var params = new URLSearchParams(location.search);
    var out = {};
    UTM_KEYS.forEach(function (key) {
      var value = params.get(key);
      if (value) out[key] = String(value).slice(0, 100);
    });
    out.link_in_bio = out.utm_content === 'link_in_bio' ? '1' : '0';
    return out;
  }

  function send(name, extra) {
    var attr = attribution();
    var payload = {
      site_version: SITE_VERSION,
      page_path: location.pathname.slice(0, 100),
      page_title: String(document.title || '').slice(0, 100),
      link_in_bio: attr.link_in_bio,
      send_to: GA_ID
    };
    UTM_KEYS.forEach(function (key) { if (attr[key]) payload[key] = attr[key]; });
    var vid = cookie('_rt_site_vid');
    if (vid) payload.visitor_id = vid.slice(0, 100);
    extra = extra || {};
    Object.keys(extra).forEach(function (key) {
      if (extra[key] == null || extra[key] === '') return;
      payload[key] = extra[key];
    });
    gtag('event', name, payload);
    window.dataLayer.push(Object.assign({ event: name }, payload));
  }

  var visibleMs = 0;
  var visibleSince = document.hidden ? null : Date.now();
  var visibleSentMs = 0;
  var maxScroll = 0;
  var sentMarks = {};
  var sectionMs = {};
  var sectionSince = {};
  var sectionSent = {};
  var hadInteraction = false;
  var hiddenFlushed = false;

  function pauseClock() {
    if (visibleSince) { visibleMs += Date.now() - visibleSince; visibleSince = null; }
    Object.keys(sectionSince).forEach(function (id) {
      sectionMs[id] = (sectionMs[id] || 0) + (Date.now() - sectionSince[id]);
    });
    sectionSince = {};
  }
  function resumeClock() {
    if (!document.hidden && visibleSince == null) visibleSince = Date.now();
  }
  function scrollPercent() {
    var height = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
    if (!height) return 0;
    return Math.max(0, Math.min(100, Math.round(((window.scrollY || 0) + window.innerHeight) / height * 100)));
  }
  function updateScroll() {
    maxScroll = Math.max(maxScroll, scrollPercent());
    [25, 50, 75, 90, 100].forEach(function (mark) {
      if (maxScroll >= mark && !sentMarks[mark]) {
        sentMarks[mark] = 1;
        send('scroll_depth', { max_scroll_percent: mark, is_final: 0 });
      }
    });
  }
  function observeSections() {
    if (!window.IntersectionObserver) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var id = entry.target.id;
        var visible = entry.isIntersecting && entry.intersectionRatio >= 0.25 && !document.hidden;
        if (visible) {
          if (!sectionSince[id]) sectionSince[id] = Date.now();
        } else if (sectionSince[id]) {
          sectionMs[id] = (sectionMs[id] || 0) + (Date.now() - sectionSince[id]);
          delete sectionSince[id];
        }
      });
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    SECTION_IDS.forEach(function (id) {
      var node = document.getElementById(id);
      if (node) observer.observe(node);
    });
  }
  function flush(exitType) {
    pauseClock();
    updateScroll();
    var delta = Math.max(0, Math.round((visibleMs - visibleSentMs) / 1000));
    visibleSentMs = visibleMs;
    send('visible_engagement', {
      engagement_seconds: delta,
      engagement_seconds_total: Math.max(0, Math.round(visibleMs / 1000)),
      exit_type: exitType,
      bounce: hadInteraction || maxScroll >= 25 ? 0 : 1,
      transport_type: 'beacon'
    });
    send('scroll_depth', { max_scroll_percent: maxScroll, is_final: 1, transport_type: 'beacon' });
    Object.keys(sectionMs).forEach(function (id) {
      var ms = sectionMs[id] || 0;
      var sent = sectionSent[id] || 0;
      var diff = ms - sent;
      if (diff < 500) return;
      sectionSent[id] = ms;
      send('section_engagement', {
        section_id: id,
        visible_seconds: Math.max(1, Math.round(diff / 1000)),
        visible_seconds_total: Math.max(1, Math.round(ms / 1000)),
        transport_type: 'beacon'
      });
    });
  }

  function ctaId(anchor) {
    if (anchor.closest('#js-bnav')) return 'bnav';
    if (anchor.closest('.l-nav')) return 'nav';
    return 'official';
  }

  document.addEventListener('click', function (event) {
    var floor = event.target.closest && event.target.closest('.c-floorBtn, [data-area]');
    if (floor) {
      hadInteraction = true;
      send('floor_plan_select', { floor_spot: floor.getAttribute('data-area') || floor.id || '' });
    }
    var thumb = event.target.closest && event.target.closest('.p-homeGallery__list li');
    if (thumb) {
      hadInteraction = true;
      var items = Array.prototype.slice.call(document.querySelectorAll('.p-homeGallery__list li'));
      send('gallery_interact', { action: 'open', photo_index: items.indexOf(thumb) + 1 });
    }
    var faq = event.target.closest && event.target.closest('.p-homeAi__section.-outline li, .p-homeAi__section li h4');
    if (faq) {
      hadInteraction = true;
      var question = (faq.querySelector('h4') || faq).textContent.trim().slice(0, 80);
      send('faq_open', { faq_question: question });
    }
    var link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    var href = link.href || '';
    if (href.indexOf('redirect-tracker-eta.vercel.app/api/redirect') !== -1) {
      hadInteraction = true;
      var id = ctaId(link);
      send('cta_click', { cta_id: id });
      send('booking_open', { cta_id: id, booking_dialog: 'external' });
      send('reserve_click', { link_url: href, cta_id: id });
      return;
    }
    if (/^https?:/i.test(href) && href.indexOf(location.hostname) === -1) {
      hadInteraction = true;
      send('outbound_click', { link_url: href, link_text: (link.textContent || '').trim().slice(0, 80) });
    }
  }, true);

  send('page_context', {
    referrer: document.referrer ? (function () { try { return new URL(document.referrer).hostname; } catch (e) { return ''; } })() : '',
    landing: location.search ? 1 : 0
  });
  observeSections();
  updateScroll();
  window.addEventListener('scroll', function () { hadInteraction = true; updateScroll(); }, { passive: true });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (!hiddenFlushed) { flush('hidden'); hiddenFlushed = true; } }
    else { hiddenFlushed = false; resumeClock(); }
  });
  window.addEventListener('pagehide', function () { if (!hiddenFlushed) { flush('pagehide'); hiddenFlushed = true; } });
})();
</script>
```
