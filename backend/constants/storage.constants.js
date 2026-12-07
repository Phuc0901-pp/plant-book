const STORAGE_LIMITS = Object.freeze({
  MAX_FILE_BYTES: 25 * 1024 * 1024,
  SHARD_PREFIX_LENGTH: 2,
  DEFAULT_VISIBILITY: 'public'
});

const ALLOWED_VISIBILITIES = Object.freeze(new Set(['public', 'private']));

const DEFAULT_ALLOWED_TYPES = Object.freeze(['jpeg', 'png', 'webp', 'gif', 'pdf', 'mp4']);

module.exports = Object.freeze({
  STORAGE_LIMITS,
  ALLOWED_VISIBILITIES,
  DEFAULT_ALLOWED_TYPES
});
