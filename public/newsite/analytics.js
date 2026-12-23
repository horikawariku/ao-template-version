import {
  GA_MEASUREMENT_ID,
  SITE_VERSION,
  collectAttribution,
  readVisitorId,
  resolveTrackingGate,
  CLARITY_PROJECT_ID,
  scrollPercent,
  reachedMilestones,
  buildEvent,
} from './analytics-core.mjs';

const gate = resolveTrackingGate({
  hostname: location.hostname,
  search: location.search,
  webdriver: navigator.webdriver,
  userAgent: navigator.userAgent,
});

const assembled = [];
const sentMilestones = [];
const sectionMs = new Map();
const sectionSentMs = new Map();
const sectionVisibleSince = new Map();
let visibleMs = 0;
let visibleSentMs = 0;
let visibleSince = document.hidden ? null : Date.now();
let maxScroll = 0;
let hiddenFlushed = false;
let hadInteraction = false;
let sectionObserver = null;

const siteVersion = () => document.querySelector('meta[name="ao-site-version"]')?.content || SITE_VERSION;

const context = () => ({
  pagePath: location.pathname,
  pageTitle: document.title,
  attribution: collectAttribution({ search: location.search, cookie: document.cookie }),
  siteVersion: siteVersion(),
  visitorId: readVisitorId(document.cookie),
});

function record(name, extra = {}) {
  const event = buildEvent(name, context(), extra);
  assembled.push({ ...event, t: Date.now(), sent: false });
  window.__aoAnalytics = snapshot();
  if (!gate.sendGa4) return event;
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', name, { ...event.params, send_to: GA_MEASUREMENT_ID });
      assembled[assembled.length - 1].sent = true;
    }
  } catch { /* 計測失敗で閲覧や予約は止めない */ }
  return event;
}

function snapshot() {
  return {
    gate,
    siteVersion: siteVersion(),
    events: assembled.slice(),
    visibleSeconds: Math.round(currentVisibleMs() / 1000),
    maxScroll,
    sections: Object.fromEntries([...new Set([...sectionMs.keys(), ...sectionVisibleSince.keys()])].map(id => [id, Math.round(currentSectionMs(id) / 1000)])),
  };
}

function currentVisibleMs() {
  return visibleMs + (visibleSince && !document.hidden ? Date.now() - visibleSince : 0);
}

function currentSectionMs(id) {
  const running = sectionVisibleSince.get(id);
  return (sectionMs.get(id) || 0) + (running && !document.hidden ? Date.now() - running : 0);
}

function pauseVisibleClock() {
  if (visibleSince) {
    visibleMs += Date.now() - visibleSince;
    visibleSince = null;
  }
  sectionVisibleSince.forEach((started, id) => {
    sectionMs.set(id, (sectionMs.get(id) || 0) + (Date.now() - started));
  });
  sectionVisibleSince.clear();
}

function resumeVisibleClock() {
  if (!document.hidden && visibleSince == null) visibleSince = Date.now();
}

function markInteraction() {
  hadInteraction = true;
}

function updateScroll() {
  const doc = document.documentElement;
  maxScroll = Math.max(maxScroll, scrollPercent({
    scrollY: window.scrollY,
    innerHeight: window.innerHeight,
    scrollHeight: Math.max(doc.scrollHeight, document.body?.scrollHeight || 0),
  }));
  reachedMilestones(maxScroll, sentMilestones).forEach(mark => {
    sentMilestones.push(mark);
    record('scroll_depth', { max_scroll_percent: mark, is_final: 0 });
  });
}

function sectionId(el) {
  if (el.id) return el.id;
  if (el.classList.contains('hero')) return 'hero';
  if (el.classList.contains('intro')) return 'intro';
  if (el.classList.contains('property-strip')) return 'property';
  if (el.classList.contains('photo-section')) return 'gallery-section';
  if (el.classList.contains('nearby-place')) return 'nearby-place';
  return el.getAttribute('data-analytics-section') || el.className.split(' ')[0] || 'section';
}

function observeSections() {
  if (sectionObserver || typeof IntersectionObserver !== 'function') return;
  const nodes = [...new Set(document.querySelectorAll('.hero, .intro, .property-strip, section[id], .photo-section, .nearby-place, main section'))];
  if (!nodes.length) return;
  sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      const id = sectionId(entry.target);
      const visible = entry.isIntersecting && entry.intersectionRatio >= 0.25 && !document.hidden;
      if (visible) {
        if (!sectionVisibleSince.has(id)) sectionVisibleSince.set(id, Date.now());
      } else if (sectionVisibleSince.has(id)) {
        sectionMs.set(id, (sectionMs.get(id) || 0) + (Date.now() - sectionVisibleSince.get(id)));
        sectionVisibleSince.delete(id);
      }
    });
  }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
  nodes.forEach(node => sectionObserver.observe(node));
}

function flush(exitType) {
  pauseVisibleClock();
  updateScroll();
  const totalMs = visibleMs;
  const deltaSeconds = Math.max(0, Math.round((totalMs - visibleSentMs) / 1000));
  visibleSentMs = totalMs;
  record('visible_engagement', {
    engagement_seconds: deltaSeconds,
    engagement_seconds_total: Math.max(0, Math.round(totalMs / 1000)),
    exit_type: exitType,
    bounce: hadInteraction || maxScroll >= 25 ? 0 : 1,
    transport_type: 'beacon',
  });
  record('scroll_depth', {
    max_scroll_percent: maxScroll,
    is_final: 1,
    transport_type: 'beacon',
  });
  const ids = new Set([...sectionMs.keys(), ...sectionSentMs.keys()]);
  ids.forEach(id => {
    const ms = sectionMs.get(id) || 0;
    const sent = sectionSentMs.get(id) || 0;
    const delta = ms - sent;
    if (delta < 500 && Math.round(delta / 1000) <= 0) return;
    sectionSentMs.set(id, ms);
    record('section_engagement', {
      section_id: id,
      visible_seconds: Math.max(1, Math.round(delta / 1000)),
      visible_seconds_total: Math.max(1, Math.round(ms / 1000)),
      transport_type: 'beacon',
    });
  });
  window.__aoAnalytics = snapshot();
}

function onHide(exitType) {
  if (!(document.hidden || exitType === 'pagehide')) return;
  if (hiddenFlushed && exitType === 'pagehide') return;
  flush(exitType);
  hiddenFlushed = true;
}

function later(fn) {
  setTimeout(fn, 0);
}

function bindUi() {
  document.addEventListener('click', event => {
    const cta = event.target.closest?.('[data-cta], [data-open-booking]');
    if (cta) {
      markInteraction();
      const ctaId = cta.getAttribute('data-cta') || 'unknown';
      record('cta_click', { cta_id: ctaId });
      if (cta.hasAttribute('data-open-booking')) {
        record('booking_open', { cta_id: ctaId, booking_dialog: 'open' });
      }
    }
    if (event.target.closest?.('.hero-prev')) {
      markInteraction();
      later(() => record('carousel_interact', { action: 'prev', slide_index: currentSlideIndex() }));
    }
    if (event.target.closest?.('.hero-next')) {
      markInteraction();
      later(() => record('carousel_interact', { action: 'next', slide_index: currentSlideIndex() }));
    }
    if (event.target.closest?.('.slide-pause')) {
      markInteraction();
      later(() => {
        const paused = document.querySelector('.slide-pause')?.getAttribute('aria-pressed') === 'true';
        record('carousel_interact', { action: paused ? 'pause' : 'resume', slide_index: currentSlideIndex() });
      });
    }
    const galleryItem = event.target.closest?.('[data-gallery]');
    if (galleryItem) {
      markInteraction();
      record('gallery_interact', {
        action: 'open',
        photo_index: Number(galleryItem.getAttribute('data-gallery')) + 1,
        photo_id: galleryItem.getAttribute('aria-label') || '',
      });
    }
    if (event.target.closest?.('#gallery-prev')) {
      markInteraction();
      later(() => record('gallery_interact', { action: 'prev', photo_index: currentGalleryIndex() }));
    }
    if (event.target.closest?.('#gallery-next')) {
      markInteraction();
      later(() => record('gallery_interact', { action: 'next', photo_index: currentGalleryIndex() }));
    }
    if (event.target.closest?.('[data-open-sauna]')) {
      markInteraction();
      record('sauna_detail_open', { cta_id: 'sauna-detail-open' });
    }
    if (event.target.closest?.('#reviews-open, .review-more')) {
      markInteraction();
      record('reviews_interact', { action: event.target.closest('#reviews-open') ? 'open' : 'expand' });
    }
    const outbound = event.target.closest?.('a[href^="http"], a[href^="mailto:"]');
    if (outbound && !outbound.classList.contains('booking-link')) {
      markInteraction();
      record('outbound_click', { link_url: outbound.href, link_text: outbound.textContent.trim().slice(0, 80) });
    }
  }, true);

  document.querySelectorAll('details').forEach(item => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      markInteraction();
      record('faq_open', { faq_question: item.querySelector('summary')?.textContent.trim().slice(0, 80) || '' });
    });
  });

  const heroSlides = document.querySelector('.hero-slides');
  if (heroSlides) {
    let startX = null;
    heroSlides.addEventListener('pointerdown', e => { startX = e.clientX; });
    heroSlides.addEventListener('pointerup', e => {
      if (startX == null) return;
      const dx = e.clientX - startX;
      startX = null;
      if (Math.abs(dx) > 45) {
        markInteraction();
        later(() => record('carousel_interact', { action: 'swipe', slide_index: currentSlideIndex(), direction: dx < 0 ? 'next' : 'prev' }));
      }
    });
  }

  const galleryLarge = document.querySelector('#gallery-large');
  if (galleryLarge) {
    let start = null;
    galleryLarge.addEventListener('pointerdown', e => { start = { x: e.clientX, y: e.clientY }; });
    galleryLarge.addEventListener('pointerup', e => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 60 && Math.abs(dy) < 60) {
        markInteraction();
        later(() => record('gallery_interact', { action: 'swipe', photo_index: currentGalleryIndex(), direction: dx < 0 ? 'next' : 'prev' }));
      }
    });
  }

  document.querySelector('#gallery-dialog')?.addEventListener('close', () => {
    record('gallery_interact', { action: 'close', photo_index: currentGalleryIndex() });
  });

  document.addEventListener('keydown', event => {
    if (!document.querySelector('#gallery-dialog')?.open) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      markInteraction();
      later(() => record('gallery_interact', { action: event.key === 'ArrowLeft' ? 'prev' : 'next', photo_index: currentGalleryIndex() }));
    }
  });

  document.addEventListener('click', event => {
    const floor = event.target.closest?.('.c-floorBtn');
    if (!floor) return;
    markInteraction();
    record('floor_plan_select', { floor_spot: floor.getAttribute('data-area') || '' });
  }, true);
}

function currentSlideIndex() {
  const slides = [...document.querySelectorAll('.hero-slide')];
  const index = slides.findIndex(slide => slide.classList.contains('is-active'));
  return index >= 0 ? index + 1 : 0;
}

function currentGalleryIndex() {
  const counter = document.querySelector('#gallery-counter')?.textContent || '';
  const match = counter.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

function installVercelGuard() {
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.va('beforeSend', event => (gate.sendVercel ? event : null));
  window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
  window.si('beforeSend', event => (gate.sendVercel ? event : null));
}

function loadClarity() {
  const fromMeta = document.querySelector('meta[name="ao-clarity-id"]')?.content?.trim() || '';
  const projectId = fromMeta || CLARITY_PROJECT_ID;
  if (!projectId || !gate.production || gate.test || gate.automated) return;
  if (window.clarity) return;
  window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
  document.head.appendChild(script);
}

if (!gate.assemble) {
  window.__aoAnalytics = snapshot();
} else {
  installVercelGuard();
  loadClarity();
  record('page_context', {
    referrer: document.referrer ? (() => { try { return new URL(document.referrer).hostname; } catch { return ''; } })() : '',
    landing: location.search ? 1 : 0,
  });
  observeSections();
  updateScroll();
  bindUi();
  addEventListener('scroll', () => { markInteraction(); updateScroll(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onHide('hidden');
    else {
      hiddenFlushed = false;
      resumeVisibleClock();
    }
  });
  addEventListener('pagehide', () => onHide('pagehide'));
  window.__aoAnalytics = snapshot();
  window.__aoAnalyticsFlush = () => { flush('manual'); return snapshot(); };
}
