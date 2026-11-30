const { isCanonicalObjectId } = require('../../../shared/utils/validators');

const VALID_AREAS = [
  'general',
  'requirements',
  'design',
  'development',
  'testing',
  'deployment',
];

const VALID_ACCESS_TYPES = ['all', 'project_members', 'selected'];
const VALID_UPDATE_TYPES = ['all', 'project_members', 'selected'];

/**
 * Validates a MongoDB ObjectId string.
 */
const isValidObjectId = isCanonicalObjectId;

/**
 * Parses and validates an external URL.
 * Strictly requires the https: protocol and max 2048 characters.
 */
const parseAndValidateUrl = (urlString) => {
  if (typeof urlString !== 'string') {
    return { valid: false, message: 'URL must be a string' };
  }
  const trimmed = urlString.trim();
  if (trimmed.length === 0) {
    return { valid: false, message: 'URL is required' };
  }
  if (trimmed.length > 2048) {
    return { valid: false, message: 'URL must not exceed 2048 characters' };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (err) {
    return { valid: false, message: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, message: 'Only HTTPS URLs are accepted' };
  }

  return { valid: true, url: trimmed, parsed };
};

/**
 * Derives document provider enum from URL hostname.
 */
const deriveProvider = (parsedUrlOrString) => {
  let hostname;
  if (typeof parsedUrlOrString === 'string') {
    const res = parseAndValidateUrl(parsedUrlOrString);
    if (!res.valid) return 'external_url';
    hostname = res.parsed.hostname.toLowerCase();
  } else if (parsedUrlOrString && parsedUrlOrString.hostname) {
    hostname = parsedUrlOrString.hostname.toLowerCase();
  } else {
    return 'external_url';
  }

  if (hostname === 'docs.google.com') {
    return 'google_doc';
  }
  if (hostname === 'drive.google.com') {
    return 'google_drive';
  }
  return 'external_url';
};


module.exports = {
  VALID_AREAS,
  VALID_ACCESS_TYPES,
  VALID_UPDATE_TYPES,
  isValidObjectId,
  parseAndValidateUrl,
  deriveProvider,
};
