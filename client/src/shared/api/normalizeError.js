const DEFAULT_ERROR_MESSAGE = 'An unexpected error occurred';

const HTTP_STATUS_CODE_MAP = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMITED',
};

const getNonEmptyString = (value) =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

const isCancelError = (error) =>
  Boolean(
    error &&
      (error.__CANCEL__ === true ||
        error.code === 'ERR_CANCELED' ||
        error.name === 'CanceledError' ||
        error.name === 'AbortError')
  );

const isTimeoutError = (error) =>
  Boolean(
    error && (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT')
  );

const mapStatusToCode = (status) => {
  if (HTTP_STATUS_CODE_MAP[status]) {
    return HTTP_STATUS_CODE_MAP[status];
  }
  if (status >= 500) {
    return 'INTERNAL_ERROR';
  }
  return 'HTTP_ERROR';
};

/**
 * Normalizes any thrown error (Axios error, backend error envelope, network/timeout/cancel error,
 * or arbitrary error value) into a consistent Error instance.
 *
 * Normalized shape:
 * - `instanceof Error` is always true
 * - `status`: HTTP status number, or `null` when no response exists
 * - `code`: backend error code or mapped client/HTTP fallback code
 * - `message`: non-empty user-safe string (never an object)
 * - `details`: value from `data.error.details ?? data.details ?? null` (`null` when absent)
 * - `cause`: original error value
 * - `normalizedMessage`: equal to `message` for compatibility with existing consumers
 * - `isNormalizedApiError`: `true` (ensures idempotency)
 *
 * @param {unknown} error
 * @returns {Error}
 */
export const normalizeError = (error) => {
  if (error instanceof Error && error.isNormalizedApiError === true) {
    return error;
  }

  const response = error?.response;
  const rawData = response?.data;
  const data = rawData && typeof rawData === 'object' ? rawData : null;

  const status =
    typeof response?.status === 'number' && Number.isFinite(response.status)
      ? response.status
      : typeof error?.status === 'number' && Number.isFinite(error.status)
        ? error.status
        : null;

  const backendCode =
    getNonEmptyString(data?.error?.code) || getNonEmptyString(data?.code);

  let code;
  if (backendCode) {
    code = backendCode;
  } else if (isCancelError(error)) {
    code = 'ERR_CANCELED';
  } else if (isTimeoutError(error)) {
    code = 'TIMEOUT';
  } else if (!response) {
    code = 'NETWORK_ERROR';
  } else if (status !== null) {
    code = mapStatusToCode(status);
  } else {
    code = 'HTTP_ERROR';
  }

  const message =
    getNonEmptyString(data?.error?.message) ||
    getNonEmptyString(data?.message) ||
    (typeof data?.error === 'string' ? getNonEmptyString(data.error) : null) ||
    getNonEmptyString(error?.normalizedMessage) ||
    getNonEmptyString(error?.message) ||
    (typeof error === 'string' ? getNonEmptyString(error) : null) ||
    DEFAULT_ERROR_MESSAGE;

  const details = data?.error?.details ?? data?.details ?? null;

  const normalized = new Error(message);
  normalized.name = 'ApiError';
  normalized.status = status;
  normalized.code = code;
  normalized.details = details;
  normalized.cause = error;
  normalized.normalizedMessage = message;
  normalized.isNormalizedApiError = true;

  return normalized;
};

export default normalizeError;
