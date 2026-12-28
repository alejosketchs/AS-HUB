import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_QUOTES, dailyQuote } from './daily-motivation.js';

test('daily reflections contain at least six months of distinct original text', () => {
  assert.ok(DAILY_QUOTES.length >= 185);
  assert.equal(new Set(DAILY_QUOTES.map(q => q.quote)).size, DAILY_QUOTES.length);
  assert.ok(DAILY_QUOTES.every(q => q.quote && q.theme));
});
test('the daily sequence has no repeats in any six-month calendar window across years', () => {
  const day = 86400000;
  for (let i = 0; i < 730; i++) {
    const start = new Date(Date.UTC(2026, 11, 28) + i * day);
    const phrases = Array.from({length:185}, (_,j) => dailyQuote(new Date(start.getTime()+j*day).toISOString().slice(0,10)).quote);
    assert.equal(new Set(phrases).size, phrases.length);
  }
  assert.equal(dailyQuote('2027-01-01').quote, dailyQuote('2027-01-01').quote);
});
