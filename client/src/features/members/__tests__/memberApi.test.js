import { apiClient } from '../../../shared/api';
import { fetchUsers, createVerifiedUser } from '../api/memberApi';
import * as memberServices from '../services';

const createAxiosError = (message, { code, status, data } = {}) => {
  const err = new Error(message);
  err.isAxiosError = true;
  if (code) err.code = code;
  if (status !== undefined) {
    err.response = { status, data };
  }
  return err;
};

describe('memberApi', () => {
  let requestSpy;

  beforeEach(() => {
    requestSpy = jest.spyOn(apiClient, 'request');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('services barrel re-exports canonical api/memberApi functions', () => {
    expect(memberServices.fetchUsers).toBe(fetchUsers);
    expect(memberServices.createVerifiedUser).toBe(createVerifiedUser);
  });

  describe('fetchUsers', () => {
    test('returns { data, meta } for canonical { success: true, data, meta } envelope and forwards params/config', async () => {
      const users = [
        { _id: '1', name: 'Alice', email: 'alice@example.com' },
        { _id: '2', name: 'Bob', email: 'bob@example.com' },
      ];
      const meta = { page: 2, limit: 20, total: 42 };
      const controller = new AbortController();

      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: { success: true, data: users, meta },
      });

      const result = await fetchUsers({ page: 2, limit: 20 }, { signal: controller.signal });

      expect(requestSpy).toHaveBeenCalledWith({
        method: 'GET',
        url: '/user/users',
        params: { page: 2, limit: 20 },
        signal: controller.signal,
      });
      expect(result).toEqual({ data: users, meta });
    });

    test('returns { data: [], meta: undefined } on HTTP 204 No Content', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 204,
        data: '',
      });

      const result = await fetchUsers();

      expect(result).toEqual({ data: [], meta: undefined });
    });

    test('rejects with MALFORMED_RESPONSE when envelope is missing data field', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: { success: true },
      });

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        code: 'MALFORMED_RESPONSE',
        isNormalizedApiError: true,
      });
    });

    test('rejects with normalized backend error when envelope has success: false with error object', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: {
          success: false,
          error: { code: 'USERS_FAILED', message: 'Failed to load users' },
        },
      });

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        code: 'USERS_FAILED',
        message: 'Failed to load users',
        normalizedMessage: 'Failed to load users',
        isNormalizedApiError: true,
      });
    });

    test('rejects with MALFORMED_RESPONSE when envelope has success: false without error object', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: { success: false, data: null },
      });

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        code: 'MALFORMED_RESPONSE',
        isNormalizedApiError: true,
      });
    });

    test.each([
      { items: [] },
      'invalid',
      123,
    ])('rejects with MALFORMED_RESPONSE when HTTP 200 data is non-array (%p)', async (badData) => {
      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: { success: true, data: badData },
      });

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        code: 'MALFORMED_RESPONSE',
        message: 'Malformed API response: expected users data to be an array.',
        isNormalizedApiError: true,
      });
    });

    test('normalizes 400 validation error with details', async () => {
      const details = [{ field: 'limit', message: 'Must be <= 100' }];
      requestSpy.mockRejectedValueOnce(
        createAxiosError('Bad Request', {
          status: 400,
          data: {
            success: false,
            error: { message: 'Invalid query', details },
          },
        })
      );

      await expect(fetchUsers({ limit: 999 })).rejects.toMatchObject({
        name: 'ApiError',
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid query',
        normalizedMessage: 'Invalid query',
        details,
        isNormalizedApiError: true,
      });
    });

    test.each([
      [401, 'UNAUTHENTICATED', 'Authentication required'],
      [403, 'FORBIDDEN', 'Access denied'],
    ])('normalizes %i auth error to %s', async (status, expectedCode, msg) => {
      requestSpy.mockRejectedValueOnce(
        createAxiosError(msg, {
          status,
          data: { success: false, error: { message: msg } },
        })
      );

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        status,
        code: expectedCode,
        message: msg,
        normalizedMessage: msg,
        isNormalizedApiError: true,
      });
    });

    test('normalizes network error to NETWORK_ERROR', async () => {
      requestSpy.mockRejectedValueOnce(createAxiosError('Network Error'));

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        status: null,
        code: 'NETWORK_ERROR',
        message: 'Network Error',
        isNormalizedApiError: true,
      });
    });

    test('normalizes timeout error to TIMEOUT', async () => {
      requestSpy.mockRejectedValueOnce(
        createAxiosError('timeout of 5000ms exceeded', { code: 'ECONNABORTED' })
      );

      await expect(fetchUsers()).rejects.toMatchObject({
        name: 'ApiError',
        status: null,
        code: 'TIMEOUT',
        isNormalizedApiError: true,
      });
    });
  });

  describe('createVerifiedUser', () => {
    const payload = { name: 'Jane Doe', email: 'jane@example.com', position: 'member' };

    test('returns { data, meta } for canonical { success: true, data, meta } envelope', async () => {
      const meta = { requestId: 'req-123' };
      const controller = new AbortController();

      requestSpy.mockResolvedValueOnce({
        status: 201,
        data: {
          success: true,
          data: { createStatus: 'success', user: payload },
          meta,
        },
      });

      const result = await createVerifiedUser(payload, { signal: controller.signal });

      expect(requestSpy).toHaveBeenCalledWith({
        method: 'POST',
        url: '/admin/users/verified',
        data: payload,
        signal: controller.signal,
      });
      expect(result).toEqual({
        data: { createStatus: 'success', user: payload },
        meta,
      });
    });

    test('returns { data: null, meta: undefined } on HTTP 204 No Content', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 204,
        data: '',
      });

      const result = await createVerifiedUser(payload);

      expect(result).toEqual({ data: null, meta: undefined });
    });

    test('rejects with MALFORMED_RESPONSE when envelope is missing data field', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: { success: true },
      });

      await expect(createVerifiedUser(payload)).rejects.toMatchObject({
        name: 'ApiError',
        code: 'MALFORMED_RESPONSE',
        isNormalizedApiError: true,
      });
    });

    test('rejects with normalized error when envelope has success: false', async () => {
      requestSpy.mockResolvedValueOnce({
        status: 200,
        data: {
          success: false,
          error: { code: 'DUPLICATE_USER', message: 'User already exists' },
        },
      });

      await expect(createVerifiedUser(payload)).rejects.toMatchObject({
        name: 'ApiError',
        code: 'DUPLICATE_USER',
        message: 'User already exists',
        normalizedMessage: 'User already exists',
        isNormalizedApiError: true,
      });
    });

    test('normalizes 400 validation error with details', async () => {
      const details = [{ field: 'email', message: 'Invalid email' }];
      requestSpy.mockRejectedValueOnce(
        createAxiosError('Validation failed', {
          status: 400,
          data: {
            success: false,
            error: { message: 'Validation failed', details },
          },
        })
      );

      await expect(createVerifiedUser(payload)).rejects.toMatchObject({
        name: 'ApiError',
        status: 400,
        code: 'VALIDATION_ERROR',
        details,
        isNormalizedApiError: true,
      });
    });

    test.each([
      [401, 'UNAUTHENTICATED', 'Authentication required'],
      [403, 'FORBIDDEN', 'Admin role required'],
    ])('normalizes %i auth error to %s', async (status, expectedCode, msg) => {
      requestSpy.mockRejectedValueOnce(
        createAxiosError(msg, {
          status,
          data: { success: false, error: { message: msg } },
        })
      );

      await expect(createVerifiedUser(payload)).rejects.toMatchObject({
        name: 'ApiError',
        status,
        code: expectedCode,
        message: msg,
        isNormalizedApiError: true,
      });
    });

    test('normalizes network and timeout errors', async () => {
      requestSpy.mockRejectedValueOnce(createAxiosError('Network Error'));
      await expect(createVerifiedUser(payload)).rejects.toMatchObject({
        code: 'NETWORK_ERROR',
        status: null,
        isNormalizedApiError: true,
      });

      requestSpy.mockRejectedValueOnce(
        createAxiosError('timeout exceeded', { code: 'ECONNABORTED' })
      );
      await expect(createVerifiedUser(payload)).rejects.toMatchObject({
        code: 'TIMEOUT',
        status: null,
        isNormalizedApiError: true,
      });
    });
  });
});
