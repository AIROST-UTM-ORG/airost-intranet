const { VALID_AREAS, parseAndValidateUrl, deriveProvider } = require('./validation.shared');

/**
 * Validates document creation payload.
 */
const validateDocumentCreate = (body) => {
  const allowedFields = ['title', 'url', 'area', 'provider'];
  const details = [];

  const bodyKeys = Object.keys(body || {});
  for (const key of bodyKeys) {
    if (!allowedFields.includes(key)) {
      details.push({ field: key, message: `Unknown field '${key}' is not allowed` });
    }
  }

  // Title
  let title = body.title;
  if (title === undefined || title === null || typeof title !== 'string') {
    details.push({ field: 'title', message: 'Title is required' });
  } else {
    title = title.trim();
    if (title.length < 1 || title.length > 120) {
      details.push({ field: 'title', message: 'Title must be between 1 and 120 characters' });
    }
  }

  // URL (Required on create)
  let parsedUrlResult;
  if (body.url === undefined || body.url === null) {
    details.push({ field: 'url', message: 'URL is required' });
  } else {
    parsedUrlResult = parseAndValidateUrl(body.url);
    if (!parsedUrlResult.valid) {
      details.push({ field: 'url', message: parsedUrlResult.message });
    }
  }

  // Area (optional, defaults to 'general')
  let area = body.area || 'general';
  if (!VALID_AREAS.includes(area)) {
    details.push({
      field: 'area',
      message: `area must be one of: ${VALID_AREAS.join(', ')}`,
    });
  }

  // Provider (Derived from hostname, ignoring client provider)
  let provider;
  if (parsedUrlResult && parsedUrlResult.valid) {
    provider = deriveProvider(parsedUrlResult.parsed);
  }

  return {
    valid: details.length === 0,
    details,
    data: details.length === 0 ? {
      title,
      url: parsedUrlResult.url,
      provider,
      area,
    } : null,
  };
};

/**
 * Validates document patch payload.
 */
const validateDocumentUpdate = (body, currentDocument) => {
  const allowedFields = ['title', 'url', 'area', 'archived', 'provider'];
  const details = [];

  const bodyKeys = Object.keys(body || {});
  if (bodyKeys.length === 0) {
    return {
      valid: false,
      details: [{ field: 'body', message: 'At least one field must be provided for update' }],
      data: null,
    };
  }

  for (const key of bodyKeys) {
    if (!allowedFields.includes(key)) {
      details.push({ field: key, message: `Unknown field '${key}' is not allowed` });
    }
  }

  const updateData = {};

  // Title
  if (body.title !== undefined) {
    if (typeof body.title !== 'string') {
      details.push({ field: 'title', message: 'Title must be a string' });
    } else {
      const trimmed = body.title.trim();
      if (trimmed.length < 1 || trimmed.length > 120) {
        details.push({ field: 'title', message: 'Title must be between 1 and 120 characters' });
      } else {
        updateData.title = trimmed;
      }
    }
  }

  // URL (Optional on update per Screen 13: "Leave empty to keep the current link")
  if (body.url !== undefined && body.url !== null && body.url !== '') {
    const urlResult = parseAndValidateUrl(body.url);
    if (!urlResult.valid) {
      details.push({ field: 'url', message: urlResult.message });
    } else {
      updateData.url = urlResult.url;
      updateData.provider = deriveProvider(urlResult.parsed);
    }
  }

  // Area
  if (body.area !== undefined) {
    if (!VALID_AREAS.includes(body.area)) {
      details.push({
        field: 'area',
        message: `area must be one of: ${VALID_AREAS.join(', ')}`,
      });
    } else {
      updateData.area = body.area;
    }
  }

  // Archived (boolean)
  if (body.archived !== undefined) {
    if (typeof body.archived !== 'boolean') {
      details.push({ field: 'archived', message: 'archived must be a boolean' });
    } else {
      updateData.archived = body.archived;
    }
  }

  return {
    valid: details.length === 0,
    details,
    data: details.length === 0 ? updateData : null,
  };
};

module.exports = { validateDocumentCreate, validateDocumentUpdate };
