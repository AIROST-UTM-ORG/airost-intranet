import { normalizeError } from './normalizeError';

const isPlainObject = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const createMalformedResponseError = (response, message) => {
  const status =
    typeof response?.status === 'number' && Number.isFinite(response.status)
      ? response.status
      : null;

  const error = new Error(message);
  error.name = 'ApiError';
  error.status = status;
  error.code = 'MALFORMED_RESPONSE';
  error.details = null;
  error.cause = response;
  error.normalizedMessage = message;
  error.isNormalizedApiError = true;

  return error;
};

/**
 * Normalizes a successful Axios response against the backend API response contract
 * (`{ success: true, data, meta? }` or HTTP `204 No Content`).
 *
 * - HTTP 204 returns `{ data: null, meta: undefined }` without inspecting `response.data`.
 * - Valid envelopes return `{ data, meta }` while preserving falsy `data` values (`false`, `0`, `null`, `""`, `[]`).
 * - Backend error envelopes returned with a 2xx status (`{ success: false, error }`) throw `normalizeError({ response })`.
 * - Any other malformed payload throws a normalized `MALFORMED_RESPONSE` error.
 *
 * @param {import('axios').AxiosResponse} response
 * @returns {{ data: any, meta: any }}
 */
export const normalizeResponse = (response) => {
  if (response?.status === 204) {
    return { data: null, meta: undefined };
  }

  const payload = response?.data;

  if (
    isPlainObject(payload) &&
    payload.success === true &&
    Object.prototype.hasOwnProperty.call(payload, 'data')
  ) {
    return {
      data: payload.data,
      meta: Object.prototype.hasOwnProperty.call(payload, 'meta')
        ? payload.meta
        : undefined,
    };
  }

  if (isPlainObject(payload) && payload.success === false && payload.error) {
    throw normalizeError({ response });
  }

  let message = 'Malformed API response: expected a { success: true, data } envelope.';
  if (!isPlainObject(payload)) {
    message = 'Malformed API response: response body must be a JSON object.';
  } else if (payload.success !== true) {
    message = 'Malformed API response: expected "success" to be true.';
  } else if (!Object.prototype.hasOwnProperty.call(payload, 'data')) {
    message = 'Malformed API response: missing required "data" field.';
  }

  throw createMalformedResponseError(response, message);
};

export default normalizeResponse;
