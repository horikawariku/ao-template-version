// 口コミ本文とホスト返信は JSON の文字列をそのまま出す（除去もエスケープもしない）。
export const PREVIEW_COUNT = 6;

const STAR = '<span></span>'.repeat(5);

function starRow(score, label, large) {
  const size = large ? ' star-row--lg' : '';
  return `<span class="star-row${size}" style="--star-pct:calc(${score} / 5 * 100%)" role="img" aria-label="${label}"><span class="star-row-base" aria-hidden="true">${STAR}</span><span class="star-row-fill" aria-hidden="true">${STAR}</span></span>`;
}

function initial(name) {
  return Array.from(name || '')[0] || '';
}

function metaLine(review) {
  return [review.location, review.date].filter(Boolean).join(' · ');
}

function folds(text) {
  return typeof text === 'string' && (text.length > 90 || text.includes('\n'));
}

export function renderSource(data) {
  return `<a class="reviews-source" href="${data.listing_url}" target="_blank" rel="noopener noreferrer"><span class="reviews-source-mark">Airbnbから掲載</span><span class="reviews-source-go">掲載ページを見る <span aria-hidden="true">↗</span><span class="sr-only">（新しいタブで開きます）</span></span></a>`;
}

export function renderOverview(data) {
  const categories = Object.entries(data.category_ratings).map(([name, score]) => (
    `<div><dt>${name}</dt><dd>${score}</dd><span class="review-bar" style="--bar:calc(${score} / 5 * 100%)"></span></div>`
  )).join('');
  return `<div class="reviews-overview"><div class="reviews-scoreblock"><p class="reviews-score">${data.overall_rating}</p>${starRow(data.overall_rating, `5段階中${data.overall_rating}`, true)}<p class="reviews-count">${data.review_count}件の口コミ</p></div><dl class="review-categories">${categories}</dl></div>`;
}

export function renderCard(review, { hostName, clamp, index, idPrefix }) {
  const bodyFolds = clamp && folds(review.text);
  const bodyId = `${idPrefix}-text-${index}`;
  const more = bodyFolds ? `<button type="button" class="review-more" aria-expanded="false" aria-controls="${bodyId}">続きを読む</button>` : '';
  let host = '';
  if (review.host_response) {
    const hostId = `${idPrefix}-host-${index}`;
    const hostFolds = clamp && folds(review.host_response);
    const hostMore = hostFolds ? `<button type="button" class="review-more" aria-expanded="false" aria-controls="${hostId}">続きを読む</button>` : '';
    host = `<blockquote class="review-host"><p class="review-host-label">${hostName}からの返信</p><p class="review-host-text${hostFolds ? ' is-clamped' : ''}" id="${hostId}">${review.host_response}</p>${hostMore}</blockquote>`;
  }
  return `<article class="review-card"><header class="review-card-head"><span class="review-avatar" aria-hidden="true">${initial(review.name)}</span><div><p class="review-name">${review.name}</p><p class="review-meta">${metaLine(review)}</p></div></header>${starRow(review.star_rating, `星${review.star_rating}`, false)}<p class="review-text${bodyFolds ? ' is-clamped' : ''}" id="${bodyId}">${review.text}</p>${more}${host}</article>`;
}

function renderCards(reviews, options) {
  return reviews.map((review, index) => renderCard(review, { ...options, index })).join('');
}

export function renderPreview(data) {
  const cards = renderCards(data.reviews.slice(0, PREVIEW_COUNT), { hostName: data.host_name, clamp: true, idPrefix: 'preview' });
  const all = data.reviews.length > PREVIEW_COUNT
    ? `<button type="button" class="button-outline reviews-all" id="reviews-open" aria-haspopup="dialog" aria-controls="reviews-dialog">すべての口コミを見る（${data.review_count}）</button>`
    : '';
  return `${renderSource(data)}${renderOverview(data)}<div class="review-grid">${cards}</div>${all}`;
}

export function renderDialog(data) {
  const cards = renderCards(data.reviews, { hostName: data.host_name, clamp: false, idPrefix: 'dialog' });
  return `${renderSource(data)}<p class="reviews-dialog-score">${starRow(data.overall_rating, `5段階中${data.overall_rating}`, true)}<span>${data.overall_rating}</span><span>${data.review_count}件の口コミ</span></p><div class="review-grid review-grid--full">${cards}</div>`;
}
