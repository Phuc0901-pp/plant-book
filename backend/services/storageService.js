const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
require('dotenv').config();
const { validateBufferMatchesAllowed } = require('../utils/magicBytes');
const { STORAGE_LIMITS, ALLOWED_VISIBILITIES, DEFAULT_ALLOWED_TYPES } = require('../constants/storage.constants');

function assertSafeObjectName(rawName) {
  const str = String(rawName || '').trim();
  if (!str || str.includes('\0') || str.includes('..') || str.includes('\\') || str.startsWith('/')) {
    const err = new Error('INVALID_STORAGE_PATH');
    err.code = 'INVALID_STORAGE_PATH';
    throw err;
  }
  const baseName = path.posix.basename(str).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!baseName || baseName === '.' || baseName === '..') {
    const err = new Error('INVALID_STORAGE_PATH');
    err.code = 'INVALID_STORAGE_PATH';
    throw err;
  }
  return baseName;
}

class StorageService {
  constructor(options = {}) {
    this.driver = (options.driver || process.env.STORAGE_DRIVER || 'supabase').toLowerCase();
    this.bucket = options.bucket || process.env.STORAGE_BUCKET_NAME || process.env.SUPABASE_BUCKET || 'plant-media';
    this.publicUrlBase = options.publicUrlBase || process.env.STORAGE_PUBLIC_URL || '';
    this.localUploadDir = path.resolve(
      options.localUploadDir || path.join(__dirname, '../../frontend/assets/uploads')
    );

    if (this.driver === 'supabase') {
      try {
        const { supabase, ensureBucket, uploadFile, deleteFile } = require('../config/supabase');
        this.supabase = supabase;
        this.ensureBucket = ensureBucket;
        this._supabaseUpload = uploadFile;
        this._supabaseDelete = deleteFile;
      } catch (err) {
        console.warn('⚠️ Supabase config not available, falling back to local storage driver.');
        this.driver = 'local';
      }
    }
  }

  buildShardedRelativePath(objectName, options = {}) {
    const baseName = assertSafeObjectName(objectName);
    const visibility = ALLOWED_VISIBILITIES.has(options.visibility)
      ? options.visibility
      : STORAGE_LIMITS.DEFAULT_VISIBILITY;
    const now = options.now instanceof Date ? options.now : new Date();
    const yyyy = String(now.getUTCFullYear());
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
    const shard = crypto
      .createHash('sha256')
      .update(baseName)
      .digest('hex')
      .slice(0, STORAGE_LIMITS.SHARD_PREFIX_LENGTH);
    return path.posix.join(visibility, yyyy, mm, shard, baseName);
  }

  resolveSafeLocalTarget(relPath) {
    const normalizedRel = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalizedRel || normalizedRel.includes('..') || normalizedRel.includes('\0')) {
      const err = new Error('INVALID_STORAGE_PATH');
      err.code = 'INVALID_STORAGE_PATH';
      throw err;
    }
    const targetPath = path.resolve(this.localUploadDir, normalizedRel);
    const rootPrefix = this.localUploadDir.endsWith(path.sep)
      ? this.localUploadDir
      : this.localUploadDir + path.sep;
    if (targetPath !== this.localUploadDir && !targetPath.startsWith(rootPrefix)) {
      const err = new Error('INVALID_STORAGE_PATH');
      err.code = 'INVALID_STORAGE_PATH';
      throw err;
    }
    return targetPath;
  }

  buildAccelRedirectHeader(relativePath) {
    const cleanRel = String(relativePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
    this.resolveSafeLocalTarget(cleanRel);
    return `/_internal_media/${cleanRel}`;
  }

  async uploadFile(objectName, buffer, mimeType, options = {}) {
    if (!objectName) {
      objectName = `upload_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    }

    assertSafeObjectName(objectName);

    if (Buffer.isBuffer(buffer)) {
      if (buffer.length > STORAGE_LIMITS.MAX_FILE_BYTES) {
        const err = new Error('FILE_TOO_LARGE');
        err.code = 'FILE_TOO_LARGE';
        throw err;
      }
      if (options.validateMagicBytes === true) {
        const check = validateBufferMatchesAllowed(
          buffer,
          options.allowedTypes || DEFAULT_ALLOWED_TYPES
        );
        if (!check.valid) {
          const err = new Error(`INVALID_FILE_MAGIC_BYTES:${check.reason}`);
          err.code = 'INVALID_FILE_MAGIC_BYTES';
          throw err;
        }
      }
    }

    if (this.driver === 'r2' || this.driver === 's3') {
      const endpoint = process.env.STORAGE_ENDPOINT;
      const accessKey = process.env.STORAGE_ACCESS_KEY_ID;
      const secretKey = process.env.STORAGE_SECRET_ACCESS_KEY;

      if (endpoint && accessKey && secretKey) {
        try {
          const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
          const s3Client = new S3Client({
            region: process.env.STORAGE_REGION || 'auto',
            endpoint,
            credentials: { accessKeyId: accessKey, secretAccessKey: secretKey }
          });

          await s3Client.send(new PutObjectCommand({
            Bucket: this.bucket,
            Key: objectName,
            Body: buffer,
            ContentType: mimeType
          }));

          const baseUrl = this.publicUrlBase || `${endpoint}/${this.bucket}`;
          return `${baseUrl.replace(/\/$/, '')}/${objectName}`;
        } catch (err) {
          console.warn('⚠️ S3/R2 direct SDK upload failed, falling back to Supabase/Local:', err.message);
        }
      }
    }

    if (this.driver === 'supabase' && typeof this._supabaseUpload === 'function') {
      try {
        return await this._supabaseUpload(objectName, buffer, mimeType);
      } catch (err) {
        console.warn('⚠️ Supabase upload failed, falling back to local:', err.message);
      }
    }

    const relPath = this.buildShardedRelativePath(objectName, options);
    const targetPath = this.resolveSafeLocalTarget(relPath);
    await fsp.mkdir(path.dirname(targetPath), { recursive: true });
    await fsp.writeFile(targetPath, buffer);

    if (options.visibility === 'private') {
      return `/api/media/private/${relPath}`;
    }
    return `/assets/uploads/${relPath}`;
  }

  async deleteFile(objectName) {
    if (!objectName) return;

    if (this.driver === 'r2' || this.driver === 's3') {
      const endpoint = process.env.STORAGE_ENDPOINT;
      const accessKey = process.env.STORAGE_ACCESS_KEY_ID;
      const secretKey = process.env.STORAGE_SECRET_ACCESS_KEY;
      if (endpoint && accessKey && secretKey) {
        try {
          const { S3Client, DeleteObjectCommand } = require('@aws-sdk/client-s3');
          const s3Client = new S3Client({
            region: process.env.STORAGE_REGION || 'auto',
            endpoint,
            credentials: { accessKeyId: accessKey, secretAccessKey: secretKey }
          });
          await s3Client.send(new DeleteObjectCommand({
            Bucket: this.bucket,
            Key: objectName
          }));
          return;
        } catch (_) {}
      }
    }

    if (this.driver === 'supabase' && typeof this._supabaseDelete === 'function') {
      try {
        await this._supabaseDelete(objectName);
      } catch (_) {}
    }

    try {
      const raw = String(objectName);
      let candidateRel = raw;
      if (raw.startsWith('/assets/uploads/')) {
        candidateRel = raw.slice('/assets/uploads/'.length);
      } else if (raw.startsWith('/api/media/private/')) {
        candidateRel = raw.slice('/api/media/private/'.length);
      } else {
        candidateRel = assertSafeObjectName(raw);
      }
      const targetPath = this.resolveSafeLocalTarget(candidateRel);
      await fsp.unlink(targetPath);
    } catch (err) {
      if (err && err.code !== 'ENOENT' && err.code !== 'INVALID_STORAGE_PATH') {
        console.warn('⚠️ Local file delete warning:', err.message);
      }
    }
  }
}

const storageService = new StorageService();
module.exports = storageService;
module.exports.StorageService = StorageService;
module.exports.assertSafeObjectName = assertSafeObjectName;
