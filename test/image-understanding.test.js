import test from 'node:test';
import assert from 'node:assert/strict';
import { getImageAttachments, downloadImageAsDataUrl, prepareMessageImages } from '../src/image-understanding.js';

test('collects and deduplicates image attachments from normalized and raw QQ events', () => {
  const image = { content_type: 'image/png', url: 'https://example.com/a.png' };
  const result = getImageAttachments({ attachments: [image] }, { attachments: [image, { content_type: 'text/plain', url: 'https://example.com/a.txt' }] });
  assert.equal(result.length, 1);
  assert.equal(result[0].url, image.url);
});

test('collects an image from a quoted message element', () => {
  const quotedImage = { content_type: 'image/gif', url: 'https://example.com/quoted.gif' };
  const result = getImageAttachments({ msg_elements: [{ content: 'quoted sticker', attachments: [quotedImage] }] }, {});
  assert.equal(result.length, 1);
  assert.equal(result[0].url, quotedImage.url);
});

test('collects quoted images from the raw QQ event and deduplicates them', () => {
  const quotedImage = { content_type: 'image/png', url: 'https://example.com/reply.png' };
  const result = getImageAttachments({}, { msg_elements: [{ attachments: [quotedImage] }] });
  assert.equal(result.length, 1);
  assert.equal(result[0].url, quotedImage.url);
});

test('ignores non-image attachments and caps the number of images', () => {
  const attachments = Array.from({ length: 5 }, (_, i) => ({ content_type: 'image/jpeg', url: `https://example.com/${i}.jpg` }));
  attachments.push({ content_type: 'text/plain', url: 'https://example.com/note.txt' });
  assert.equal(getImageAttachments({ attachments }).length, 3);
});

test('downloads an image into a data URL for multimodal chat completion', async () => {
  const attachment = { content_type: 'image/png', url: 'https://example.com/a.png' };
  const fetchImpl = async () => new Response(Buffer.from([1, 2, 3]), {
    status: 200,
    headers: { 'content-type': 'image/png', 'content-length': '3' }
  });
  const result = await downloadImageAsDataUrl(attachment, fetchImpl);
  assert.equal(result, 'data:image/png;base64,AQID');
});

test('rejects insecure image URLs and unsupported formats', async () => {
  await assert.rejects(() => downloadImageAsDataUrl({ url: 'http://example.com/a.png', content_type: 'image/png' }), /HTTPS/);
  await assert.rejects(() => downloadImageAsDataUrl({ url: 'https://example.com/a.svg', content_type: 'image/svg+xml' }, async () => new Response('<svg/>', {
    status: 200, headers: { 'content-type': 'image/svg+xml' }
  })), /Unsupported image format/);
});

test('reports attachment download failures without crashing the message handler', async () => {
  const result = await prepareMessageImages({ attachments: [{ content_type: 'image/png', url: 'https://example.com/a.png' }] }, {}, { warn() {} }, async () => new Response('', { status: 404 }));
  assert.equal(result.detected, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.images.length, 0);
});
