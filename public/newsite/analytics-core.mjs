export const GA_MEASUREMENT_ID = 'G-21WD5RYR4M';
export const SITE_VERSION = 'ao-newsite';
export const CLARITY_PROJECT_ID = 'zxbqh8ltm1';
export const RT_VISITOR_COOKIE = '_rt_site_vid';
export const PRODUCTION_HOSTS = [
  'saunavilla-ao.vercel.app',
  'saunavilla-ao-horikawarikus-projects.vercel.app',
];
export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
export const SCROLL_MILESTONES = [25, 50, 75, 90, 100];

const AUTOMATED_UA = /HeadlessChrome|Playwright|puppeteer|PhantomJS|Chrome-Lighthouse|PTST\/|bot|crawler|spider|preview/i;

export function readSearchParams(search) {
  try {
    return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  } catch {
    return new URLSearchParams();
  }
}

export function isProductionHost(hostname) {
  return PRODUCTION_HOSTS.includes(String(hostname || '').toLowerCase());
}

export function isTestTraffic(search) {
  return readSearchParams(search || '').get('s') === 'test';
}

export function isAutomatedBrowser({ webdriver, userAgent } = {}) {
  if (webdriver) return true;
  return AUTOMATED_UA.test(String(userAgent || ''));
}

export function resolveTrackingGate({ hostname, search, webdriver, userAgent } = {}) {
  const production = isProductionHost(hostname);
  const test = isTestTraffic(search);
  const automated = isAutomatedBrowser({ webdriver, userAgent });
  const preview = !production;
  return {
    production,
    preview,
    test,
    automated,
    sendGa4: production && !test && !automated,
    sendVercel: production && !test && !automated,
    assemble: !test,
  };
}

export function readCookieAttribution(cookie) {
  const entry = String(cookie || '').split('; ').find(value => value.startsWith('ao_utm='));
  if (!entry) return {};
  try {
    const parsed = JSON.parse(decodeURIComponent(entry.slice('ao_utm='.length)));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function readVisitorId(cookie) {
  const entry = String(cookie || '').split('; ').find(value => value.startsWith(`${RT_VISITOR_COOKIE}=`));
  if (!entry) return '';
  try {
    return decodeURIComponent(entry.slice(RT_VISITOR_COOKIE.length + 1)).slice(0, 100);
  } catch {
    return entry.slice(RT_VISITOR_COOKIE.length + 1).slice(0, 100);
  }
}

export function collectAttribution({ search, cookie } = {}) {
  const params = readSearchParams(search || '');
  const stored = readCookieAttribution(cookie);
  const attribution = {};
  UTM_KEYS.forEach(key => {
    const fromUrl = params.get(key);
    const fromCookie = stored[key];
    const value = fromUrl || fromCookie;
    if (value) attribution[key] = String(value).slice(0, 100);
  });
  attribution.link_in_bio = attribution.utm_content === 'link_in_bio' ? '1' : '0';
  return attribution;
}

export function clipParam(value, max = 100) {
  if (value == null) return '';
  return String(value).slice(0, max);
}

export function scrollPercent({ scrollY, innerHeight, scrollHeight }) {
  const height = Number(scrollHeight) || 0;
  if (height <= 0) return 0;
  const seen = (Number(scrollY) || 0) + (Number(innerHeight) || 0);
  return Math.max(0, Math.min(100, Math.round((seen / height) * 100)));
}

export function reachedMilestones(maxPercent, alreadySent = []) {
  const sent = new Set(alreadySent);
  return SCROLL_MILESTONES.filter(mark => maxPercent >= mark && !sent.has(mark));
}

export function baseEventParams({
  pagePath,
  pageTitle,
  attribution,
  siteVersion = SITE_VERSION,
  visitorId = '',
  extra = {},
} = {}) {
  const params = {
    site_version: siteVersion,
    page_path: clipParam(pagePath || '/', 100),
    page_title: clipParam(pageTitle || '', 100),
    link_in_bio: attribution?.link_in_bio || '0',
  };
  if (visitorId) params.visitor_id = clipParam(visitorId);
  UTM_KEYS.forEach(key => {
    if (attribution?.[key]) params[key] = clipParam(attribution[key]);
  });
  Object.entries(extra).forEach(([key, value]) => {
    if (value == null || value === '') return;
    params[key] = typeof value === 'number' ? value : clipParam(value);
  });
  return params;
}

export function buildEvent(name, context, extra = {}) {
  return {
    name,
    params: baseEventParams({ ...context, extra }),
  };
}
