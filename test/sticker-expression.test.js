import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStickerExpression } from '../src/sticker-expression.js';

test('extracts a selected sticker category without exposing the marker', () => {
  assert.deepEqual(parseStickerExpression('哼，才不是在夸你呢！\n[[STICKER:可爱]]'), {
    text: '哼，才不是在夸你呢！', category: '可爱'
  });
});

test('keeps the reply text and skips sticker when model chooses NONE', () => {
  assert.deepEqual(parseStickerExpression('今天先认真解决问题。\n[[STICKER:NONE]]'), {
    text: '今天先认真解决问题。', category: null
  });
});

test('does not send a sticker when no valid terminal marker exists', () => {
  assert.deepEqual(parseStickerExpression('普通回复'), { text: '普通回复', category: null });
  assert.deepEqual(parseStickerExpression('回复内容\n[[STICKER:猫猫]]'), {
    text: '回复内容\n[[STICKER:猫猫]]', category: null
  });
});

test('handles empty or non-string model output safely', () => {
  assert.deepEqual(parseStickerExpression(null), { text: '', category: null });
});
