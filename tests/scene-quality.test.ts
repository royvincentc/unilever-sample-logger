import test from 'node:test';
import assert from 'node:assert/strict';
import { nextQuality, QUALITY } from '../src/scene/quality.ts';

test('fast frames keep the current level', () => {
  assert.equal(nextQuality(0, 16.7), 0);
});

test('slow frames step down one level', () => {
  assert.equal(nextQuality(0, 40), 1);
  assert.equal(nextQuality(1, 80), 2);
});

test('slow frames at the last level fall back to video', () => {
  assert.equal(nextQuality(QUALITY.length - 1, 80), 'video');
});

test('33 ms frames at a 30 fps cap are on budget', () => {
  assert.equal(nextQuality(1, 33), 1);
});
