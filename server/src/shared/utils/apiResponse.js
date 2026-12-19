const isPlainObject = (value) =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

const isCanonicalSuccessEnvelope = (body) =>
  isPlainObject(body) &&
  body.success === true &&
  Object.prototype.hasOwnProperty.call(body, 'data');

const isCanonicalErrorEnvelope = (body) =>
  isPlainObject(body) &&
  body.success === false &&
  isPlainObject(body.error) &&
  typeof body.error.code === 'string' &&
  typeof body.error.message === 'string';

/**
 * Builds consistent success and error JSON responses for API handlers.
 */
const sendSuccess = (res, data, status = 200, meta) => {
  const payload = { success: true, data };
  if (meta !== undefined) payload.meta = meta;
  if (status === 204) return res.status(204).end();
  return res.status(status).json(payload);
};

const sendError = (res, status, code, message, details) => {
  const error = { code, message };
  if (details !== undefined && details !== null) error.details = details;
  return res.status(status).json({ success: false, error });
};

module.exports = {
  isPlainObject,
  isCanonicalSuccessEnvelope,
  isCanonicalErrorEnvelope,
  sendSuccess,
  sendError,
};
