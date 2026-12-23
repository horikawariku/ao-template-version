import {
  UTM_KEYS, localDateKey, nightsBetween, mergeAttribution, reservationUrl,
  DEFAULT_GUESTS, MIN_GUESTS, MAX_GUESTS, EXTRA_GUEST_YEN, villaNightLabel, formatYen,
  readNightRates, blockedNights, nearbyOpenDates, soldOutNotice, rangeBlockedNotice, stayQuote,
} from './booking-core.mjs';

const $ = selector => document.querySelector(selector);
const $$ = selector => Array.from(document.querySelectorAll(selector));
const today = new Date();
const todayKey = localDateKey(today);
let viewMonth = new Date(today.getFullYear(), today.getMonth(), 1);
const firstMonth = viewMonth.getTime();
const state = {start: '', end: '', cta: 'sticky', selecting: 'start', guests: DEFAULT_GUESTS, notice: ''};
let attribution = {};

// Airhostの日別最低料金 (redirect-tracker経由・24hキャッシュ)。取得失敗時は価格表示なしで通常動作。
const RATES_URL = 'https://redirect-tracker-eta.vercel.app/api/rates/ao';
let perNight = {};
let unavailable = {};

// Same source propagation and 30-day first-party cookie as the original AO site.
// No production page-view beacon or new advertising pixels are added to this separate design.
try {
  const entry = document.cookie.split('; ').find(value => value.startsWith('ao_utm='));
  const previous = entry ? JSON.parse(decodeURIComponent(entry.slice('ao_utm='.length))) : {};
  attribution = mergeAttribution(previous, new URL(location.href).searchParams);
} catch {
  attribution = mergeAttribution({}, new URL(location.href).searchParams);
}
try {
  const currentUrl = new URL(location.href);
  const incoming = UTM_KEYS.some(key => currentUrl.searchParams.get(key));
  if (incoming && Object.keys(attribution).length) {
    document.cookie = `ao_utm=${encodeURIComponent(JSON.stringify(attribution))}; path=/; max-age=${30 * 86400}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
  }
  let changed = false;
  UTM_KEYS.forEach(key => {
    if (attribution[key] && !currentUrl.searchParams.has(key)) { currentUrl.searchParams.set(key, attribution[key]); changed = true; }
  });
  if (changed) history.replaceState(history.state, '', currentUrl.toString());
} catch { /* Booking still works when browser storage is unavailable. */ }

$$('[data-keep-attribution]').forEach(link => {
  const target = new URL(link.getAttribute('href'), location.href);
  UTM_KEYS.forEach(key => { if (attribution[key]) target.searchParams.set(key, attribution[key]); });
  link.href = target.toString();
});

function closeDialog(dialog) { if (dialog?.open) dialog.close(); }
function openDialog(dialog) {
  $$('dialog[open]').forEach(closeDialog);
  dialog.showModal();
}
$$('[data-close-dialog]').forEach(button => button.addEventListener('click', () => closeDialog(button.closest('dialog'))));
$$('dialog').forEach(dialog => {
  let startedOutside = false;
  const outside = e => { const r = dialog.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  dialog.addEventListener('pointerdown', e => { startedOutside = e.target === dialog && outside(e); });
  dialog.addEventListener('click', e => { if (startedOutside && e.target === dialog && outside(e)) closeDialog(dialog); startedOutside = false; });
});
$$('[data-open-menu]').forEach(button => button.addEventListener('click', () => openDialog($('#menu-dialog'))));
$$('[data-open-sauna]').forEach(button => button.addEventListener('click', () => {
  const dialog = $('#sauna-dialog');
  openDialog(dialog);
  dialog.scrollTop = 0;
}));
const FLOOR_SPOTS = {
  'left-top': { floor: '1f', name: 'ダイニング', desc: '10名以上着席可能なダイニングテーブルと75型の大型テレビを設置', photos: ['assets/floor/home_tjh_floor_left-top01.jpg', 'assets/floor/home_tjh_floor_left-top02.jpg'] },
  'left-middle': { floor: '1f', name: '畳の大広間', desc: '大勢で囲める畳の大広間', photos: ['assets/floor/home_tjh_floor_left-middle01.jpg', 'assets/floor/home_tjh_floor_left-middle02.jpg'] },
  'left-bottom': { floor: '1f', name: '廊下', desc: '廊下の向こうには開放的な自然と採光', photos: ['assets/floor/home_tjh_floor_left-bottom01.jpg', 'assets/floor/home_tjh_floor_left-bottom02.jpg'] },
  bathroom: { floor: '1f', name: 'バスルーム', desc: 'サウナだけでなく通常のバスルームもございます', photos: ['assets/floor/home_tjh_floor_bathroom01.jpg', 'assets/floor/home_tjh_floor_bathroom02.jpg'] },
  kitchen: { floor: '1f', name: 'キッチン', desc: 'お弁当やカップ麺、トースト、インスタントコーヒーも可能', photos: ['assets/floor/home_tjh_floor_kitchen01.jpg', 'assets/floor/home_tjh_floor_kitchen02.jpg'] },
  'right-top': { floor: '1f', name: '脱衣所', desc: 'サウナ前に脱衣所もございます。ドライヤーもご用意', photos: ['assets/floor/home_tjh_floor_right-top01.jpg', 'assets/floor/home_tjh_floor_right-top02.jpg'] },
  sauna: { floor: '1f', name: 'サウナ', desc: 'もはや説明不要のサウナ室。映像・音楽と温度調節、セルフロウリュで', photos: ['assets/floor/home_tjh_floor_sauna01.jpg', 'assets/floor/home_tjh_floor_sauna02.jpg'] },
  totonoi: { floor: '1f', name: 'シャワー・水風呂', desc: 'すぐに浴びれるシャワー。キンキンの水風呂。5台のインフィニティチェア', photos: ['assets/floor/home_tjh_floor_totonoi01.jpg', 'assets/floor/home_tjh_floor_totonoi02.jpg'] },
  wc: { floor: '1f', name: 'トイレ', desc: '落ち着いた内装のトイレ2台。ウォシュレット付き。', photos: ['assets/floor/home_tjh_floor_wc01.jpg', 'assets/floor/home_tjh_floor_wc02.jpg'] },
  'bedroom-left-top': { floor: '2f', name: '寝室', desc: '各ベッドにはライトスタンドとミニテーブルも', photos: ['assets/floor/home_tjh_floor_bedroom-left-top01.jpg', 'assets/floor/home_tjh_floor_bedroom-left-top02.jpg'] },
  'bedroom-left-bottom': { floor: '2f', name: 'ベッドのある寝室', desc: '見晴らしの良い窓際に配置された、5台のベッド（全7台）', photos: ['assets/floor/home_tjh_floor_bedroom-left-bottom01.jpg', 'assets/floor/home_tjh_floor_bedroom-left-bottom02.jpg'] },
  'bedroom-right': { floor: '2f', name: '和室', desc: 'せっかくの古民家だから、畳に近いお布団でも（最大3組）', photos: ['assets/floor/home_tjh_floor_bedroom-right01.jpg', 'assets/floor/home_tjh_floor_bedroom-right02.jpg'] },
};

function showFloorSpot(id) {
  const spot = FLOOR_SPOTS[id];
  if (!spot) return;
  $$('.c-floorBtn').forEach(area => {
    const on = area.getAttribute('data-area') === id;
    area.classList.toggle('is-active', on);
    area.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $$('[data-floor-photos]').forEach(panel => {
    if (panel.dataset.floorPhotos !== spot.floor) {
      panel.hidden = true;
      return;
    }
    panel.querySelector('.floor-photos-title').textContent = spot.name;
    const images = panel.querySelectorAll('img');
    images[0].src = spot.photos[0];
    images[0].alt = `${spot.name}。${spot.desc}`;
    images[1].src = spot.photos[1];
    images[1].alt = `${spot.name}の別の写真。${spot.desc}`;
    panel.querySelector('.floor-photos-desc').textContent = spot.desc;
    panel.hidden = false;
    panel.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  });
}

$$('[data-floor-map]').forEach(host => {
  const img = host.querySelector('img');
  if (!img) return;
  fetch(img.getAttribute('src')).then(response => {
    if (!response.ok) throw new Error('floor map');
    return response.text();
  }).then(markup => {
    host.innerHTML = markup;
    host.querySelectorAll('.c-floorBtn').forEach(area => {
      const id = area.getAttribute('data-area');
      if (!FLOOR_SPOTS[id]) return;
      area.setAttribute('aria-pressed', 'false');
      const choose = () => showFloorSpot(id);
      area.addEventListener('click', choose);
      area.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose();
        }
      });
    });
  }).catch(() => { /* 図の読み込みに失敗したときは、静的な間取り図を残す。 */ });
});
$$('.menu-nav a').forEach(link => link.addEventListener('click', () => closeDialog($('#menu-dialog'))));

const shortDate = key => { if (!key) return '日付を選択'; const [year, month, date] = key.split('-').map(Number); return `${month}月${date}日`; };
const compactDate = key => { const [, month, date] = key.split('-').map(Number); return `${month}/${date}`; };
const displayDate = key => `${key.slice(0, 4)}年${shortDate(key)}`;
const hasRange = () => nightsBetween(state.start, state.end) > 0;

function renderEstimate() {
  const el = $('#stay-estimate');
  if (!el) return;
  const quote = Object.keys(perNight).length ? stayQuote(state.start, state.end, state.guests, perNight) : null;
  if (!quote) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  if (quote.partial) {
    el.textContent = 'この期間は料金を取得できない日があるため、総額は予約画面でご確認ください。';
    return;
  }
  const per = `${quote.guests}名で割った1名あたりの目安は${formatYen(quote.perPerson)}です。`;
  if (quote.extraPeople > 0) {
    el.textContent = `${quote.nights}泊・${quote.guests}名の総額目安 ${formatYen(quote.total)}（5名までの一棟料金 ${formatYen(quote.base)}＋6名以降 ${formatYen(EXTRA_GUEST_YEN)}×${quote.extraPeople}名×${quote.nights}泊）。${per}`;
  } else {
    el.textContent = `${quote.nights}泊・${quote.guests}名の総額目安 ${formatYen(quote.total)}（5名までの一棟料金）。${per}`;
  }
}

function renderBookingSummary() {
  $('#selected-start').textContent = shortDate(state.start);
  $('#selected-end').textContent = shortDate(state.end);
  $('#select-start').classList.toggle('is-selecting', state.selecting === 'start');
  $('#select-end').classList.toggle('is-selecting', state.selecting === 'end');
  const guestCount = $('#guest-count');
  if (guestCount) guestCount.textContent = `${state.guests}名`;
  const valid = hasRange();
  if (state.start) {
    const barText = valid ? `${compactDate(state.start)} — ${compactDate(state.end)}` : `${compactDate(state.start)} — 日付を選択`;
    ['#bar-date-text', '#intro-date-text'].forEach(sel => { const el = $(sel); if (el) el.textContent = barText; });
  }
  const datedLink = $('#dated-booking');
  datedLink.href = reservationUrl({...state, attribution});
  datedLink.setAttribute('aria-disabled', String(!valid));
  datedLink.textContent = valid ? `この日程の空室・料金を見る（${nightsBetween(state.start, state.end)}泊・${state.guests}名） ↗` : '日程を選択してください ↗';
  $('#undated-booking').href = reservationUrl({cta: state.cta, guests: state.guests, attribution});
  const status = $('#calendar-status');
  if (state.notice) status.textContent = state.notice;
  else status.textContent = valid && state.selecting !== 'start' ? `${displayDate(state.start)}〜${displayDate(state.end)}・${nightsBetween(state.start, state.end)}泊・${state.guests}名` : state.selecting === 'end' && state.start ? 'チェックアウト日を選択してください。' : 'チェックイン日を選択してください。';
  renderEstimate();
}

function selectDay(key) {
  if (key < todayKey) return;
  const asStart = state.selecting === 'start' || !state.start || key <= state.start;
  if (asStart) {
    if (unavailable[key]) {
      state.notice = soldOutNotice(key, nearbyOpenDates(key, unavailable, {today: todayKey}));
      renderCalendar(); renderBookingSummary();
      $(`[data-date="${key}"]`)?.focus({preventScroll: true});
      return;
    }
    state.start = key; state.end = ''; state.selecting = 'end'; state.notice = '';
  } else {
    const blocked = blockedNights(state.start, key, unavailable);
    if (blocked.length) {
      state.notice = rangeBlockedNotice(state.start, blocked, nearbyOpenDates(blocked[0], unavailable, {today: todayKey}));
      renderCalendar(); renderBookingSummary();
      $(`[data-date="${key}"]`)?.focus({preventScroll: true});
      return;
    }
    state.end = key; state.selecting = 'complete'; state.notice = '';
  }
  renderCalendar(); renderBookingSummary();
  $(`[data-date="${key}"]`)?.focus({preventScroll: true});
}

function renderCalendar() {
  const year = viewMonth.getFullYear(); const month = viewMonth.getMonth();
  $('#calendar-month').textContent = `${year}年 ${month + 1}月`;
  $('#previous-month').disabled = viewMonth.getTime() <= firstMonth;
  const grid = $('#calendar-grid'); grid.replaceChildren();
  const offset = new Date(year, month, 1).getDay();
  const last = new Date(year, month + 1, 0).getDate();
  for (let empty = 0; empty < offset; empty++) { const span = document.createElement('span'); span.setAttribute('aria-hidden', 'true'); grid.append(span); }
  for (let date = 1; date <= last; date++) {
    const key = localDateKey(new Date(year, month, date));
    const button = document.createElement('button');
    button.className = 'day'; button.dataset.date = key;
    const num = document.createElement('span');
    num.className = 'day-num'; num.textContent = date;
    button.append(num);
    const past = key < todayKey;
    const full = !past && !!unavailable[key];
    button.disabled = past;
    button.classList.toggle('is-full', full);
    if (full) button.setAttribute('aria-disabled', 'true');
    const priceLabel = past || full ? '' : villaNightLabel(perNight[key]);
    if (full || priceLabel) {
      const price = document.createElement('small');
      price.className = 'day-price'; price.textContent = full ? '満室' : priceLabel;
      button.append(price);
    }
    const selected = key === state.start || key === state.end;
    button.classList.toggle('is-selected', selected);
    button.classList.toggle('in-range', !!state.start && !!state.end && key > state.start && key < state.end && !full);
    button.classList.toggle('is-today', key === todayKey);
    button.setAttribute('aria-label', `${year}年${month + 1}月${date}日${full ? ' 満室' : ''}${key === state.start ? ' チェックイン日' : key === state.end ? ' チェックアウト日' : ''}`);
    button.setAttribute('aria-pressed', String(selected));
    if (key === todayKey) button.setAttribute('aria-current', 'date');
    button.addEventListener('click', () => { if (state.selecting === 'complete') state.selecting = 'start'; selectDay(key); });
    button.addEventListener('keydown', event => {
      const movement = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7}[event.key];
      if (!movement) return;
      event.preventDefault();
      const target = new Date(year, month, date + movement); const targetKey = localDateKey(target);
      if (targetKey < todayKey) return;
      if (target.getMonth() !== month || target.getFullYear() !== year) { viewMonth = new Date(target.getFullYear(), target.getMonth(), 1); renderCalendar(); }
      $(`[data-date="${targetKey}"]`)?.focus();
    });
    grid.append(button);
  }
}

$$('[data-open-booking]').forEach(button => button.addEventListener('click', () => {
  state.cta = button.dataset.cta || 'sticky';
  renderCalendar(); renderBookingSummary();
  openDialog($('#booking-dialog'));
}));
$('#previous-month').addEventListener('click', () => { if (viewMonth.getTime() > firstMonth) { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1); renderCalendar(); } });
$('#next-month').addEventListener('click', () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1); renderCalendar(); });
$('#select-start').addEventListener('click', () => { state.selecting = 'start'; state.notice = ''; renderBookingSummary(); });
$('#select-end').addEventListener('click', () => { state.selecting = state.start ? 'end' : 'start'; state.notice = ''; renderBookingSummary(); });
$('#guest-dec')?.addEventListener('click', () => { state.guests = Math.max(MIN_GUESTS, state.guests - 1); renderBookingSummary(); });
$('#guest-inc')?.addEventListener('click', () => { state.guests = Math.min(MAX_GUESTS, state.guests + 1); renderBookingSummary(); });
$$('.booking-link').forEach(link => link.addEventListener('click', event => {
  if (link.getAttribute('aria-disabled') === 'true') { event.preventDefault(); return; }
  try { if (typeof window.fbq === 'function') window.fbq('track', 'InitiateCheckout'); } catch { /* Never block reservation navigation on optional analytics. */ }
}));
// href は redirect-tracker で、302 の先が kyotoya.airhost.co。拡張計測の外部クリックは
// 中間ドメインしか残さないので、遷移は止めずに予約クリックだけ GA4 へ送る。
$$('.booking-link').forEach(link => link.addEventListener('click', () => {
  if (link.getAttribute('aria-disabled') === 'true') return;
  try {
    if (typeof window.gtag === 'function') {
      const visitor = document.cookie.split('; ').find(value => value.startsWith('_rt_site_vid='));
      const visitorId = visitor ? decodeURIComponent(visitor.slice('_rt_site_vid='.length)) : '';
      const payload = { link_url: link.href, site_version: 'ao-newsite' };
      if (visitorId) payload.visitor_id = visitorId;
      window.gtag('event', 'reserve_click', payload);
    }
  } catch { /* Never block reservation navigation on optional analytics. */ }
}));
renderCalendar(); renderBookingSummary();

function applyRates(data) {
  const parsed = readNightRates(data);
  if (!Object.keys(parsed.prices).length && !Object.keys(parsed.unavailable).length) return;
  perNight = parsed.prices;
  unavailable = parsed.unavailable;
  if (state.start && unavailable[state.start]) {
    state.notice = soldOutNotice(state.start, nearbyOpenDates(state.start, unavailable, {today: todayKey}));
    state.start = ''; state.end = ''; state.selecting = 'start';
  } else if (state.start && state.end) {
    const blocked = blockedNights(state.start, state.end, unavailable);
    if (blocked.length) {
      state.notice = rangeBlockedNotice(state.start, blocked, nearbyOpenDates(blocked[0], unavailable, {today: todayKey}));
      state.end = ''; state.selecting = 'end';
    }
  }
  if (Object.keys(perNight).length) {
    $('#calendar-price-note')?.removeAttribute('hidden');
    const priceNum = $('#bar-price-num');
    if (priceNum) {
      const openPrices = Object.entries(perNight).filter(([date]) => !unavailable[date]).map(([, price]) => price);
      const min = Math.min(...(openPrices.length ? openPrices : Object.values(perNight)));
      priceNum.textContent = `¥${min.toLocaleString('ja-JP')}`;
      const unit = $('#bar-price-unit');
      if (unit) unit.textContent = '〜/棟・泊';
    }
  }
  renderCalendar();
  renderBookingSummary();
}

fetch(RATES_URL)
  .then(r => (r.ok ? r.json() : null))
  .then(data => { if (data) applyRates(data); })
  .catch(() => { /* 価格が取れなくても予約動線は通常どおり */ });

// 固定バー: FV(1画面目)では隠し、スクロールで表示 (heroが無いページでは常時表示)
const bookingBar = $('.booking-bar');
if (bookingBar) {
  if ($('.hero')) {
    const toggleBar = () => bookingBar.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.55);
    addEventListener('scroll', toggleBar, {passive: true});
    toggleBar();
  } else {
    bookingBar.classList.add('is-visible');
  }
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
if ($('.hero')) {
const slides = $$('.hero-slide');
let slide = 0; let userPaused = false; let heroHovered = false;
function showSlide(next) {
  slides[slide].classList.remove('is-active');
  slide = (next + slides.length) % slides.length;
  slides[slide].classList.add('is-active');
  $('#slide-number').textContent = String(slide + 1).padStart(2, '0');
}
function updatePauseButton() {
  const paused = userPaused || reducedMotion.matches;
  $('.slide-pause').disabled = reducedMotion.matches;
  $('.slide-pause').setAttribute('aria-pressed', String(paused));
  $('.slide-pause').setAttribute('aria-label', reducedMotion.matches ? '動きを減らす設定により自動切り替えを停止中' : paused ? '写真の自動切り替えを再開' : '写真の自動切り替えを停止');
  $('.slide-pause').firstElementChild.textContent = paused ? '▷' : 'Ⅱ';
}
$('.hero-prev').addEventListener('click', () => { showSlide(slide - 1); userPaused = true; updatePauseButton(); });
$('.hero-next').addEventListener('click', () => { showSlide(slide + 1); userPaused = true; updatePauseButton(); });
$('.slide-pause').addEventListener('click', () => { userPaused = !userPaused; updatePauseButton(); });
$('.hero').addEventListener('mouseenter', () => { heroHovered = true; });
$('.hero').addEventListener('mouseleave', () => { heroHovered = false; });
// 横スワイプで画像を切り替え (縦スクロールは通常どおり)
let swipeX = null;
const heroSlides = $('.hero-slides');
heroSlides.addEventListener('pointerdown', e => { swipeX = e.clientX; });
heroSlides.addEventListener('pointerup', e => {
  if (swipeX === null) return;
  const dx = e.clientX - swipeX; swipeX = null;
  if (Math.abs(dx) > 45) { showSlide(slide + (dx < 0 ? 1 : -1)); userPaused = true; updatePauseButton(); }
});
heroSlides.addEventListener('pointercancel', () => { swipeX = null; });
setInterval(() => {
  if (!userPaused && !heroHovered && !reducedMotion.matches && !document.hidden && !$('.hero').contains(document.activeElement) && !$('dialog[open]')) showSlide(slide + 1);
}, 2000);
reducedMotion.addEventListener('change', updatePauseButton); updatePauseButton();

}

const galleryItems = $$('[data-gallery]');
if (galleryItems.length && $('#gallery-dialog')) {
let galleryIndex = 0;
function showGallery(index) {
  galleryIndex = (index + galleryItems.length) % galleryItems.length;
  const image = galleryItems[galleryIndex].querySelector('img');
  $('#gallery-large').src = image.src; $('#gallery-large').alt = image.alt;
  $('#gallery-caption').textContent = image.alt;
  $('#gallery-counter').textContent = `${String(galleryIndex + 1).padStart(2, '0')} / ${String(galleryItems.length).padStart(2, '0')}`;
}
galleryItems.forEach((button, index) => button.addEventListener('click', () => { showGallery(index); openDialog($('#gallery-dialog')); }));
$('#gallery-prev').addEventListener('click', () => showGallery(galleryIndex - 1));
$('#gallery-next').addEventListener('click', () => showGallery(galleryIndex + 1));
$('#gallery-dialog').addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') { event.preventDefault(); showGallery(galleryIndex - 1); }
  if (event.key === 'ArrowRight') { event.preventDefault(); showGallery(galleryIndex + 1); }
});

let swipeStart = null;
$('#gallery-large').addEventListener('pointerdown', event => { swipeStart = {x: event.clientX, y: event.clientY}; });
$('#gallery-large').addEventListener('pointerup', event => {
  if (!swipeStart) return;
  const dx = event.clientX - swipeStart.x; const dy = event.clientY - swipeStart.y;
  if (Math.abs(dx) > 60 && Math.abs(dy) < 60) showGallery(galleryIndex + (dx < 0 ? 1 : -1));
  swipeStart = null;
});
$('#gallery-large').addEventListener('pointercancel', () => { swipeStart = null; });
}

// 口コミは予約動線と分けて読む。失敗しても予約はそのまま動く。
function bindReviewFolds(root) {
  root.querySelectorAll('.review-more').forEach(button => {
    const text = button.previousElementSibling;
    if (!text || text.scrollHeight <= text.clientHeight + 1) {
      text?.classList.remove('is-clamped');
      button.remove();
      return;
    }
    button.addEventListener('click', () => {
      const open = button.getAttribute('aria-expanded') === 'true';
      text.classList.toggle('is-clamped', open);
      button.setAttribute('aria-expanded', String(!open));
      button.textContent = open ? '続きを読む' : '閉じる';
    });
  });
}

async function mountReviews() {
  const mount = $('#reviews-mount');
  const dialogBody = $('#reviews-dialog-body');
  if (!mount || !dialogBody) return;
  try {
    const { renderPreview, renderDialog } = await import('./reviews-ui.mjs');
    const res = await fetch(new URL('reviews.json', import.meta.url));
    if (!res.ok) return;
    const data = await res.json();
    mount.innerHTML = renderPreview(data);
    dialogBody.innerHTML = renderDialog(data);
    const title = $('#reviews-dialog-title');
    if (title) title.textContent = `ご宿泊者の声（${data.review_count}）`;
    const measure = () => bindReviewFolds(mount);
    if (document.fonts?.ready) document.fonts.ready.then(measure);
    else measure();
    $('#reviews-open')?.addEventListener('click', () => {
      const dialog = $('#reviews-dialog');
      openDialog(dialog);
      dialog.scrollTop = 0;
    });
  } catch { /* 口コミが読めなくても、予約など他の機能は動かす。 */ }
}
mountReviews();
