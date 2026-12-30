import defaultApiClient, {
  apiClient,
  apiRequest,
  normalizeResponse,
  normalizeError,
  resetAuthUnauthorizedLock,
} from '../../../../shared/api';

const createMockAxiosError = (message, { code, config, response } = {}) => {
  const err = new Error(message);
  err.isAxiosError = true;
  if (code) err.code = code;
  if (config) err.config = config;
  if (response) err.response = response;
  return err;
};

describe('shared/api integration (apiRequest & apiClient)', () => {
  const originalAdapter = apiClient.defaults.adapter;
  const originalLocation = window.location;
  let unauthorizedHandler;

  const setPathname = (pathname) => {
    delete window.location;
    window.location = { ...originalLocation, pathname };
  };

  beforeEach(() => {
    resetAuthUnauthorizedLock();
    setPathname('/projects');
    unauthorizedHandler = jest.fn();
    window.addEventListener('auth:unauthorized', unauthorizedHandler);
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    window.removeEventListener('auth:unauthorized', unauthorizedHandler);
    window.location = originalLocation;
    jest.restoreAllMocks();
  });

  test('barrel index exports apiClient, apiRequest, normalizeResponse, normalizeError, and resetAuthUnauthorizedLock', () => {
    expect(defaultApiClient).toBe(apiClient);
    expect(typeof apiRequest).toBe('function');
    expect(typeof normalizeResponse).toBe('function');
    expect(typeof normalizeError).toBe('function');
    expect(typeof resetAuthUnauthorizedLock).toBe('function');
  });

  test('apiRequest returns { data, meta } for canonical backend success envelope', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: {
        success: true,
        data: [{ id: '1', name: 'Robotics' }],
        meta: { total: 1 },
      },
    }));

    const result = await apiRequest({ method: 'get', url: '/projects' });

    expect(result).toEqual({
      data: [{ id: '1', name: 'Robotics' }],
      meta: { total: 1 },
    });
  });

  test('apiRequest handles HTTP 204 No Content cleanly', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      status: 204,
      statusText: 'No Content',
      headers: {},
      config,
      data: '',
    }));

    const result = await apiRequest({ method: 'delete', url: '/projects/1' });

    expect(result).toEqual({ data: null, meta: undefined });
  });

  test('apiRequest rejects with normalized error on HTTP error responses', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => {
      throw createMockAxiosError('Request failed with status code 404', {
        code: 'ERR_BAD_REQUEST',
        config,
        response: {
          status: 404,
          statusText: 'Not Found',
          headers: {},
          config,
          data: {
            success: false,
            error: {
              code: 'PROJECT_NOT_FOUND',
              message: 'Project does not exist',
              details: { projectId: '999' },
            },
          },
        },
      });
    });

    let caught;
    try {
      await apiRequest({ method: 'get', url: '/projects/999' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught.isNormalizedApiError).toBe(true);
    expect(caught.status).toBe(404);
    expect(caught.code).toBe('PROJECT_NOT_FOUND');
    expect(caught.message).toBe('Project does not exist');
    expect(caught.normalizedMessage).toBe('Project does not exist');
    expect(caught.details).toEqual({ projectId: '999' });
  });

  test('apiRequest rejects with MALFORMED_RESPONSE when 200 payload is not a valid envelope', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: { rawLegacyField: true },
    }));

    let caught;
    try {
      await apiRequest({ method: 'get', url: '/legacy' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught.isNormalizedApiError).toBe(true);
    expect(caught.code).toBe('MALFORMED_RESPONSE');
    expect(caught.status).toBe(200);
  });

  test('apiRequest preserves Axios cancellation errors without wrapping', async () => {
    const cancelErr = createMockAxiosError('canceled', { code: 'ERR_CANCELED' });
    cancelErr.__CANCEL__ = true;

    apiClient.defaults.adapter = jest.fn(async () => {
      throw cancelErr;
    });

    let caught;
    try {
      await apiRequest({ method: 'get', url: '/projects' });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBe(cancelErr);
    expect(caught.isNormalizedApiError).toBeUndefined();
    expect(unauthorizedHandler).not.toHaveBeenCalled();
  });

  test('apiRequest preserves existing 401 auth:unauthorized dispatch and lock behavior', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => {
      throw createMockAxiosError('Unauthorized', {
        code: 'ERR_BAD_REQUEST',
        config,
        response: {
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
          data: {
            success: false,
            error: { code: 'UNAUTHENTICATED', message: 'Session expired' },
          },
        },
      });
    });

    await expect(apiRequest({ method: 'get', url: '/projects' })).rejects.toMatchObject({
      isNormalizedApiError: true,
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Session expired',
    });
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);

    // Second 401 while locked does not dispatch again
    await expect(apiRequest({ method: 'get', url: '/user/users' })).rejects.toMatchObject({
      status: 401,
    });
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);

    // Unlock and verify next 401 dispatches again
    resetAuthUnauthorizedLock();
    await expect(apiRequest({ method: 'get', url: '/projects' })).rejects.toMatchObject({
      status: 401,
    });
    expect(unauthorizedHandler).toHaveBeenCalledTimes(2);
  });

  test('apiClient retains backward compatibility by returning raw Axios responses on success', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: { 'x-test': '1' },
      config,
      data: { legacy: 'payload' },
    }));

    const rawResponse = await apiClient.get('/legacy-endpoint');
    expect(rawResponse.status).toBe(200);
    expect(rawResponse.data).toEqual({ legacy: 'payload' });
    expect(rawResponse.headers).toMatchObject({ 'x-test': '1' });
  });
});
