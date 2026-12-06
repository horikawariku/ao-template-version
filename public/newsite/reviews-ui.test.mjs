import test from 'node:test';
import assert from 'node:assert/strict';
import data from './reviews.json' with { type: 'json' };
import { PREVIEW_COUNT, renderPreview, renderDialog, renderCard } from './reviews-ui.mjs';

const preview = renderPreview(data);
const dialog = renderDialog(data);
const dialogCards = dialog.split('<article class="review-card">').slice(1);
const previewCards = preview.split('<article class="review-card">').slice(1);

test('JSONの28件・総合4.89・カテゴリをそのまま出す', () => {
  assert.equal(data.reviews.length, 28);
  assert.equal(data.review_count, 28);
  assert.equal(data.overall_rating, 4.89);
  assert.deepEqual(data.category_ratings, {
    '清潔さ': 4.9,
    '情報の正確さ': 4.8,
    'チェックイン': 4.9,
    'コミュニケーション': 4.9,
    'ロケーション': 4.8,
    '価格': 4.7,
  });
  assert.equal(previewCards.length, PREVIEW_COUNT);
  assert.equal(dialogCards.length, 28);
  assert.match(preview, /すべての口コミを見る（28）/);
  assert.match(preview, />4\.89</);
  for (const [name, score] of Object.entries(data.category_ratings)) {
    assert.ok(preview.includes(`<dt>${name}</dt><dd>${score}</dd>`));
  }
});

test('各口コミの名前・場所・日付・星・本文・ホスト返信を原文のまま含む', () => {
  data.reviews.forEach((review, index) => {
    const card = dialogCards[index];
    assert.ok(card.includes(review.name));
    assert.ok(card.includes(review.location));
    assert.ok(card.includes(review.date));
    assert.ok(card.includes(review.text), review.name);
    assert.ok(card.includes(`aria-label="星${review.star_rating}"`));
    if (review.host_response) {
      assert.ok(card.includes(review.host_response), review.name);
      assert.ok(card.includes(`${data.host_name}からの返信`));
    } else {
      assert.equal(card.includes('review-host'), false, review.name);
    }
  });
});

test('初面は先頭6件だけで、7件目以降はダイアログ側だけ', () => {
  assert.ok(preview.includes(data.reviews[5].text));
  assert.equal(preview.includes(data.reviews[6].text), false);
  assert.ok(dialog.includes(data.reviews[6].text));
  assert.ok(dialog.includes(data.reviews[27].text));
});

test('Airbnbから掲載と掲載ページへのリンクがある', () => {
  for (const html of [preview, dialog]) {
    assert.ok(html.includes('Airbnbから掲載'));
    assert.ok(html.includes(`href="${data.listing_url}"`));
    assert.ok(html.includes('target="_blank"'));
    assert.ok(html.includes('rel="noopener noreferrer"'));
  }
  assert.equal(data.listing_url, 'https://www.airbnb.jp/rooms/1284407424119810378');
});

test('本文はエスケープせずそのままHTMLに入る', () => {
  const html = renderCard({
    name: '検証',
    location: '大阪',
    date: '2026年1月',
    star_rating: 5,
    text: 'a <b>太字</b> c & d',
    host_response: '返信 <i>そのまま</i>',
  }, { hostName: 'Yuki', clamp: false, index: 0, idPrefix: 'fixture' });
  assert.ok(html.includes('a <b>太字</b> c & d'));
  assert.ok(html.includes('返信 <i>そのまま</i>'));
  assert.equal(html.includes('&lt;'), false);
  assert.equal(html.includes('&amp;'), false);
});
