const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, test, assert } = require('../test-framework');
const { StorageService } = require('../../services/storageService');
const { detectFileType, validateBufferMatchesAllowed } = require('../../utils/magicBytes');

describe('Suite 37: Async Sharded NAS Storage, Magic-Byte Validation, Path Traversal & Nginx X-Accel-Redirect', () => {
  test('37.1 detectFileType validates JPEG/PNG/PDF magic bytes and rejects spoofed polyglot scripts', () => {
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const spoofedJpg = Buffer.from('<script>alert(1)</script>', 'utf8');

    assert.strictEqual(detectFileType(validJpeg), 'jpeg');
    assert.strictEqual(detectFileType(validPng), 'png');
    assert.strictEqual(detectFileType(spoofedJpg), null);

    const badCheck = validateBufferMatchesAllowed(spoofedJpg, ['jpeg', 'png']);
    assert.strictEqual(badCheck.valid, false);
    assert.strictEqual(badCheck.reason, 'UNRECOGNIZED_MAGIC_BYTES');
  });

  test('37.2 StorageService performs non-blocking parallel sharded uploads without event-loop freeze', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-nas-storage-'));
    try {
      const svc = new StorageService({ driver: 'local', localUploadDir: tempDir });
      const jpegBuf = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1024, 0x41)]);

      let maxLagMs = 0;
      let lastTick = performance.now();
      const timer = setInterval(() => {
        const now = performance.now();
        const lag = now - lastTick - 5;
        if (lag > maxLagMs) maxLagMs = lag;
        lastTick = now;
      }, 5);

      const uploads = Array.from({ length: 20 }, (_, idx) =>
        svc.uploadFile(`leaf_${idx}.jpg`, jpegBuf, 'image/jpeg', {
          visibility: 'public',
          validateMagicBytes: true
        })
      );
      const urls = await Promise.all(uploads);
      clearInterval(timer);

      assert.strictEqual(urls.length, 20);
      assert.ok(/^\/assets\/uploads\/public\/\d{4}\/\d{2}\/[a-f0-9]{2}\/leaf_0\.jpg$/.test(urls[0]));
      assert.ok(maxLagMs < 50, `Event loop lag too high: ${maxLagMs.toFixed(2)}ms`);

      const privateUrl = await svc.uploadFile('disease_01.jpg', jpegBuf, 'image/jpeg', {
        visibility: 'private',
        validateMagicBytes: true
      });
      assert.ok(privateUrl.startsWith('/api/media/private/private/'));

      const fakeBuf = Buffer.from('#!/bin/sh\nrm -rf /\n', 'utf8');
      await assert.rejects(
        () => svc.uploadFile('malware.jpg', fakeBuf, 'image/jpeg', { validateMagicBytes: true }),
        /INVALID_FILE_MAGIC_BYTES/
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  test('37.3 StorageService blocks path traversal and builds valid Nginx X-Accel-Redirect headers', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-nas-sec-'));
    try {
      const svc = new StorageService({ driver: 'local', localUploadDir: tempDir });
      const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

      await assert.rejects(
        () => svc.uploadFile('../../.env.nas', validPng, 'image/png'),
        /INVALID_STORAGE_PATH/
      );
      await assert.rejects(
        () => svc.uploadFile('sub\\..\\evil.png', validPng, 'image/png'),
        /INVALID_STORAGE_PATH/
      );

      assert.throws(() => svc.buildAccelRedirectHeader('../../etc/passwd'), /INVALID_STORAGE_PATH/);
      const accel = svc.buildAccelRedirectHeader('private/2026/11/ab/disease.jpg');
      assert.strictEqual(accel, '/_internal_media/private/2026/11/ab/disease.jpg');
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
