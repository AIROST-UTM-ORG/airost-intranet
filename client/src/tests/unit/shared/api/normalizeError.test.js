import { normalizeError } from '../../../../shared/api/normalizeError';

describe('shared/api/normalizeError', () => {
  test('normalizes canonical backend error envelope { success: false, error: { code, message, details } }', () => {
    const rawError = new Error('Request failed with status code 422');
    rawError.response = {
      status: 422,
      data: {
        success: false,
        error: {
          code: 'INVALID_PAYLOAD',
          message: 'Title is required',
          details: [{ field: 'title', reason: 'missing' }],
        },
      },
    };

    const normalized = normalizeError(rawError);

    expect(normalized).toBeInstanceOf(Error);
    expect(normalized.status).toBe(422);
    expect(normalized.code).toBe('INVALID_PAYLOAD');
    expect(normalized.message).toBe('Title is required');
    expect(normalized.normalizedMessage).toBe('Title is required');
    expect(normalized.details).toEqual([{ field: 'title', reason: 'missing' }]);
    expect(normalized.cause).toBe(rawError);
    expect(normalized.isNormalizedApiError).toBe(true);
  });

  test('normalizes non-envelope HTTP errors ({ message }, { error: string }, 502 plain text)', () => {
    const messagePayloadErr = {
      message: 'Request failed with status code 400',
      response: {
        status: 400,
        data: { message: 'Invalid query parameter', details: ['page must be >= 1'] },
      },
    };
    const res1 = normalizeError(messagePayloadErr);
    expect(res1).toBeInstanceOf(Error);
    expect(res1.status).toBe(400);
    expect(res1.code).toBe('VALIDATION_ERROR');
    expect(res1.message).toBe('Invalid query parameter');
    expect(res1.details).toEqual(['page must be >= 1']);

    const stringErrorPayloadErr = {
      message: 'Request failed with status code 403',
      response: {
        status: 403,
        data: { error: 'Forbidden resource' },
      },
    };
    const res2 = normalizeError(stringErrorPayloadErr);
    expect(res2.status).toBe(403);
    expect(res2.code).toBe('FORBIDDEN');
    expect(res2.message).toBe('Forbidden resource');
    expect(res2.details).toBeNull();

    const plainText502Err = {
      message: 'Request failed with status code 502',
      response: {
        status: 502,
        data: '<html><body>502 Bad Gateway</body></html>',
      },
    };
    const res3 = normalizeError(plainText502Err);
    expect(res3.status).toBe(502);
    expect(res3.code).toBe('INTERNAL_ERROR');
    expect(res3.message).toBe('Request failed with status code 502');
    expect(res3.details).toBeNull();
  });

  test('never exposes an object as message and follows message fallback precedence', () => {
    const objectError = {
      normalizedMessage: 'Interceptor fallback message',
      message: 'Axios generic message',
      response: {
        status: 500,
        data: { error: { nested: 'not a string' } },
      },
    };

    const normalized = normalizeError(objectError);
    expect(typeof normalized.message).toBe('string');
    expect(normalized.message).toBe('Interceptor fallback message');
    expect(normalized.normalizedMessage).toBe('Interceptor fallback message');
  });

  test.each([
    [400, 'VALIDATION_ERROR'],
    [401, 'UNAUTHENTICATED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [422, 'VALIDATION_ERROR'],
    [429, 'RATE_LIMITED'],
    [500, 'INTERNAL_ERROR'],
    [503, 'INTERNAL_ERROR'],
    [418, 'HTTP_ERROR'],
  ])('maps HTTP status %i without backend code to %s', (status, expectedCode) => {
    const normalized = normalizeError({
      message: `HTTP ${status}`,
      response: { status, data: {} },
    });

    expect(normalized.status).toBe(status);
    expect(normalized.code).toBe(expectedCode);
  });

  test('normalizes network errors when error.response is missing', () => {
    const networkErr = new Error('Network Error');
    networkErr.code = 'ERR_NETWORK';

    const normalized = normalizeError(networkErr);

    expect(normalized).toBeInstanceOf(Error);
    expect(normalized.status).toBeNull();
    expect(normalized.code).toBe('NETWORK_ERROR');
    expect(normalized.message).toBe('Network Error');
    expect(normalized.normalizedMessage).toBe('Network Error');
    expect(normalized.details).toBeNull();
    expect(normalized.cause).toBe(networkErr);
  });

  test.each(['ECONNABORTED', 'ETIMEDOUT'])('normalizes %s timeout errors to TIMEOUT', (code) => {
    const timeoutErr = new Error('timeout of 10000ms exceeded');
    timeoutErr.code = code;

    const normalized = normalizeError(timeoutErr);

    expect(normalized.status).toBeNull();
    expect(normalized.code).toBe('TIMEOUT');
    expect(normalized.message).toBe('timeout of 10000ms exceeded');
    expect(normalized.cause).toBe(timeoutErr);
  });

  test('normalizes cancellation errors to ERR_CANCELED', () => {
    const cancelErr = new Error('canceled');
    cancelErr.code = 'ERR_CANCELED';
    cancelErr.name = 'CanceledError';
    cancelErr.__CANCEL__ = true;

    const normalized = normalizeError(cancelErr);

    expect(normalized).toBeInstanceOf(Error);
    expect(normalized.status).toBeNull();
    expect(normalized.code).toBe('ERR_CANCELED');
    expect(normalized.message).toBe('canceled');
    expect(normalized.cause).toBe(cancelErr);
  });

  test('is idempotent when called on an already-normalized error', () => {
    const first = normalizeError(new Error('Initial failure'));
    const second = normalizeError(first);

    expect(second).toBe(first);
    expect(second.isNormalizedApiError).toBe(true);
  });

  test('handles null, undefined, and primitive inputs safely', () => {
    const fromNull = normalizeError(null);
    expect(fromNull).toBeInstanceOf(Error);
    expect(fromNull.status).toBeNull();
    expect(fromNull.code).toBe('NETWORK_ERROR');
    expect(fromNull.message).toBe('An unexpected error occurred');

    const fromString = normalizeError('Something failed');
    expect(fromString).toBeInstanceOf(Error);
    expect(fromString.message).toBe('Something failed');
    expect(fromString.normalizedMessage).toBe('Something failed');
  });
});
