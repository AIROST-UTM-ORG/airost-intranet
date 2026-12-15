import apiClient, { resetAuthUnauthorizedLock } from '../../../shared/api';
import { setUseMock } from '../../../features/documentation/shared/api/mockData';
import { extractError } from '../../../features/documentation/shared/api/client';
import {
  listSpaces,
  getSpace,
  createSpace,
  updateSpace,
  deleteSpace,
  listProjects,
  listMembers,
} from '../../../features/documentation/spaces/api/spaceApi';

const createMockAxiosError = (message, { code, config, response } = {}) => {
  const err = new Error(message);
  err.isAxiosError = true;
  if (code) err.code = code;
  if (config) err.config = config;
  if (response) err.response = response;
  return err;
};

describe('spaces/api/spaceApi routing and standardized response handling', () => {
  const originalAdapter = apiClient.defaults.adapter;
  let capturedRequests;

  beforeEach(() => {
    resetAuthUnauthorizedLock();
    setUseMock(false);
    capturedRequests = [];
    apiClient.defaults.adapter = jest.fn(async (config) => {
      capturedRequests.push({
        method: (config.method || 'get').toUpperCase(),
        baseURL: config.baseURL,
        url: config.url,
        withCredentials: config.withCredentials,
      });

      if (config.url === '/airost/doc/spaces' && config.method === 'get') {
        return {
          data: {
            success: true,
            data: [{ _id: 'space-1', title: 'Engineering', canManage: true, documentCount: 2 }],
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }
      if (config.url === '/user/users') {
        return {
          data: {
            success: true,
            data: [{ _id: '65f29d20c571c48201a11111', name: 'Alice', email: 'alice@example.com' }],
          },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }
      if (config.url === '/projects') {
        return {
          data: { success: true, data: [{ _id: 'proj-1', title: 'Rover' }] },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }
      if (config.method === 'delete') {
        return {
          data: { success: true, data: { deletedSpaceId: 'space-1', deletedDocumentsCount: 2 } },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        };
      }
      return {
        data: { success: true, data: { _id: 'space-1', title: 'Test Space', canManage: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    });
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    setUseMock(true);
    jest.restoreAllMocks();
  });

  test('routes all spaceApi endpoints through apiRequest and unwraps canonical envelopes', async () => {
    const spaces = await listSpaces();
    const space = await getSpace('space-1');
    const created = await createSpace({ title: 'New Space', description: 'Desc' });
    const updated = await updateSpace('space-1', { title: 'Updated Space' });
    const deleted = await deleteSpace('space-1');
    const projects = await listProjects();
    const members = await listMembers();

    expect(spaces[0]).toMatchObject({ _id: 'space-1', isManager: true, documentCount: 2 });
    expect(space).toMatchObject({ _id: 'space-1', isManager: true });
    expect(created).toMatchObject({ _id: 'space-1', canManage: true });
    expect(updated).toMatchObject({ _id: 'space-1', canManage: true });
    expect(deleted).toEqual({ deletedSpaceId: 'space-1', deletedDocumentsCount: 2 });
    expect(projects).toEqual([{ _id: 'proj-1', title: 'Rover' }]);
    expect(members).toEqual([
      { _id: '65f29d20c571c48201a11111', name: 'Alice', email: 'alice@example.com' },
    ]);

    expect(capturedRequests).toEqual([
      expect.objectContaining({ method: 'GET', baseURL: '/api', url: '/airost/doc/spaces', withCredentials: true }),
      expect.objectContaining({ method: 'GET', baseURL: '/api', url: '/airost/doc/spaces/space-1', withCredentials: true }),
      expect.objectContaining({ method: 'POST', baseURL: '/api', url: '/airost/doc/spaces', withCredentials: true }),
      expect.objectContaining({ method: 'PATCH', baseURL: '/api', url: '/airost/doc/spaces/space-1', withCredentials: true }),
      expect.objectContaining({ method: 'DELETE', baseURL: '/api', url: '/airost/doc/spaces/space-1', withCredentials: true }),
      expect.objectContaining({ method: 'GET', baseURL: '/api', url: '/projects', withCredentials: true }),
      expect.objectContaining({ method: 'GET', baseURL: '/api', url: '/user/users', withCredentials: true }),
    ]);
  });

  test('handles HTTP 204 No Content cleanly on deleteSpace', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      status: 204,
      statusText: 'No Content',
      headers: {},
      config,
      data: '',
    }));

    await expect(deleteSpace('space-1')).resolves.toBeNull();
  });

  test('normalizes 400 validation errors with details, 401/403 auth errors, and network failures', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => {
      throw createMockAxiosError('Request failed with status code 400', {
        code: 'ERR_BAD_REQUEST',
        config,
        response: {
          status: 400,
          statusText: 'Bad Request',
          headers: {},
          config,
          data: {
            success: false,
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Title is required',
              details: [{ field: 'title', message: 'Title is required' }],
            },
          },
        },
      });
    });

    await expect(createSpace({ title: '', description: '' })).rejects.toMatchObject({
      isNormalizedApiError: true,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Title is required',
      details: [{ field: 'title', message: 'Title is required' }],
    });

    try {
      await createSpace({ title: '', description: '' });
    } catch (err) {
      expect(extractError(err)).toEqual({
        message: 'Title is required',
        code: 'VALIDATION_ERROR',
        details: [{ field: 'title', message: 'Title is required' }],
      });
    }

    apiClient.defaults.adapter = jest.fn(async (config) => {
      throw createMockAxiosError('Request failed with status code 403', {
        code: 'ERR_BAD_REQUEST',
        config,
        response: {
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          config,
          data: {
            success: false,
            error: { code: 'FORBIDDEN', message: 'Only admins can delete spaces' },
          },
        },
      });
    });

    await expect(deleteSpace('space-1')).rejects.toMatchObject({
      isNormalizedApiError: true,
      status: 403,
      code: 'FORBIDDEN',
      message: 'Only admins can delete spaces',
    });

    apiClient.defaults.adapter = jest.fn(async (config) => {
      throw createMockAxiosError('Network Error', {
        code: 'ERR_NETWORK',
        config,
      });
    });

    await expect(listSpaces()).rejects.toMatchObject({
      isNormalizedApiError: true,
      status: null,
      code: 'NETWORK_ERROR',
      message: 'Network Error',
    });
  });
});
