const crypto = require('crypto');
const fs = require('fs');
const fsp = fs.promises;

const MAGIC_HEADER = Buffer.from('PBBK1', 'ascii');
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MIN_KEY_CHARS = 32;

function resolveBackupKey(keyOverride, env = process.env) {
  const raw = keyOverride || (env && env.BACKUP_ENCRYPTION_KEY);
  if (!raw || String(raw).length < MIN_KEY_CHARS) {
    const err = new Error('CRITICAL_SECURITY_CONFIG: BACKUP_ENCRYPTION_KEY (>= 32 chars) is required.');
    err.code = 'CRITICAL_SECURITY_CONFIG';
    throw err;
  }
  return crypto.createHash('sha256').update(String(raw), 'utf8').digest();
}

function sha256Hex(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function encryptBuffer(plainBuffer, keyOverride = null, env = process.env) {
  const key = resolveBackupKey(keyOverride, env);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(MAGIC_HEADER);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC_HEADER, iv, tag, encrypted]);
}

function decryptBuffer(encBuffer, keyOverride = null, env = process.env) {
  const minLen = MAGIC_HEADER.length + IV_BYTES + TAG_BYTES;
  if (!Buffer.isBuffer(encBuffer) || encBuffer.length < minLen) {
    const err = new Error('BACKUP_CORRUPTED_OR_TAMPERED');
    err.code = 'BACKUP_CORRUPTED_OR_TAMPERED';
    throw err;
  }
  const header = encBuffer.subarray(0, MAGIC_HEADER.length);
  if (!header.equals(MAGIC_HEADER)) {
    const err = new Error('BACKUP_INVALID_MAGIC_HEADER');
    err.code = 'BACKUP_INVALID_MAGIC_HEADER';
    throw err;
  }
  const ivStart = MAGIC_HEADER.length;
  const tagStart = ivStart + IV_BYTES;
  const ctStart = tagStart + TAG_BYTES;
  const iv = encBuffer.subarray(ivStart, tagStart);
  const tag = encBuffer.subarray(tagStart, ctStart);
  const ciphertext = encBuffer.subarray(ctStart);

  try {
    const key = resolveBackupKey(keyOverride, env);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(MAGIC_HEADER);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch (_) {
    const err = new Error('BACKUP_CORRUPTED_OR_TAMPERED');
    err.code = 'BACKUP_CORRUPTED_OR_TAMPERED';
    throw err;
  }
}

async function sha256FileHex(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const rs = fs.createReadStream(filePath);
    rs.on('error', reject);
    rs.on('data', (chunk) => hash.update(chunk));
    rs.on('end', () => resolve(hash.digest('hex')));
  });
}

async function encryptFile(inputPath, outputPath, keyOverride = null, env = process.env) {
  const key = resolveBackupKey(keyOverride, env);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(MAGIC_HEADER);

  const headerPlaceholder = Buffer.concat([MAGIC_HEADER, iv, Buffer.alloc(TAG_BYTES)]);
  let bytesWritten = headerPlaceholder.length;
  const tmpPath = `${outputPath}.tmp-${process.pid}-${Date.now()}`;

  try {
    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(tmpPath);
      const rs = fs.createReadStream(inputPath);
      ws.on('error', reject);
      rs.on('error', reject);
      ws.write(headerPlaceholder);
      rs.on('data', (chunk) => {
        const enc = cipher.update(chunk);
        if (enc.length) {
          bytesWritten += enc.length;
          if (!ws.write(enc)) {
            rs.pause();
            ws.once('drain', () => rs.resume());
          }
        }
      });
      rs.on('end', () => {
        try {
          const finalChunk = cipher.final();
          if (finalChunk.length) {
            bytesWritten += finalChunk.length;
            ws.write(finalChunk);
          }
          ws.end();
        } catch (err) {
          reject(err);
        }
      });
      ws.on('finish', resolve);
    });

    const tag = cipher.getAuthTag();
    const fh = await fsp.open(tmpPath, 'r+');
    try {
      await fh.write(tag, 0, TAG_BYTES, MAGIC_HEADER.length + IV_BYTES);
    } finally {
      await fh.close();
    }
    await fsp.rename(tmpPath, outputPath);
    const checksum = await sha256FileHex(outputPath);
    await fsp.writeFile(`${outputPath}.sha256`, `${checksum}\n`, 'utf8');
    return { outputPath, checksum, bytes: bytesWritten };
  } catch (err) {
    await fsp.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

async function decryptFile(inputPath, outputPath, keyOverride = null, env = process.env) {
  const headerSize = MAGIC_HEADER.length + IV_BYTES + TAG_BYTES;
  const stat = await fsp.stat(inputPath);
  if (!stat || stat.size < headerSize) {
    const err = new Error('BACKUP_CORRUPTED_OR_TAMPERED');
    err.code = 'BACKUP_CORRUPTED_OR_TAMPERED';
    throw err;
  }

  const headBuf = Buffer.alloc(headerSize);
  const fh = await fsp.open(inputPath, 'r');
  try {
    await fh.read(headBuf, 0, headerSize, 0);
  } finally {
    await fh.close();
  }

  const header = headBuf.subarray(0, MAGIC_HEADER.length);
  if (!header.equals(MAGIC_HEADER)) {
    const err = new Error('BACKUP_INVALID_MAGIC_HEADER');
    err.code = 'BACKUP_INVALID_MAGIC_HEADER';
    throw err;
  }

  const iv = headBuf.subarray(MAGIC_HEADER.length, MAGIC_HEADER.length + IV_BYTES);
  const tag = headBuf.subarray(MAGIC_HEADER.length + IV_BYTES, headerSize);
  const tmpPath = `${outputPath}.tmp-${process.pid}-${Date.now()}`;

  try {
    const key = resolveBackupKey(keyOverride, env);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(MAGIC_HEADER);
    decipher.setAuthTag(tag);

    let plainBytes = 0;
    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(tmpPath);
      const rs = fs.createReadStream(inputPath, { start: headerSize });
      ws.on('error', reject);
      rs.on('error', reject);
      rs.on('data', (chunk) => {
        const dec = decipher.update(chunk);
        if (dec.length) {
          plainBytes += dec.length;
          if (!ws.write(dec)) {
            rs.pause();
            ws.once('drain', () => rs.resume());
          }
        }
      });
      rs.on('end', () => {
        try {
          const finalChunk = decipher.final();
          if (finalChunk.length) {
            plainBytes += finalChunk.length;
            ws.write(finalChunk);
          }
          ws.end();
        } catch (err) {
          reject(err);
        }
      });
      ws.on('finish', resolve);
    });

    await fsp.rename(tmpPath, outputPath);
    return { outputPath, bytes: plainBytes };
  } catch (_) {
    await fsp.unlink(tmpPath).catch(() => {});
    const err = new Error('BACKUP_CORRUPTED_OR_TAMPERED');
    err.code = 'BACKUP_CORRUPTED_OR_TAMPERED';
    throw err;
  }
}

async function runCli() {
  const [cmd, inputPath, outputPath] = process.argv.slice(2);
  if (cmd === 'encrypt' && inputPath && outputPath) {
    const res = await encryptFile(inputPath, outputPath);
    console.log(JSON.stringify(res));
    return;
  }
  if (cmd === 'decrypt' && inputPath && outputPath) {
    const res = await decryptFile(inputPath, outputPath);
    console.log(JSON.stringify(res));
    return;
  }
  console.error('Usage: node backup-crypto.js <encrypt|decrypt> <inputPath> <outputPath>');
  process.exit(1);
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = {
  MAGIC_HEADER,
  resolveBackupKey,
  sha256Hex,
  encryptBuffer,
  decryptBuffer,
  encryptFile,
  decryptFile
};
