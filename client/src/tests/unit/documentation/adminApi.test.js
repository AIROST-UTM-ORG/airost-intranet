import apiClient, { resetAuthUnauthorizedLock } from '../../../shared/api';
import { setUseMock } from '../../../features/documentation/shared/api/mockData';
import {
  getAdminSpaces,
  reassignSpaceOwner,
  deleteSpace,
  listMembers,
} from '../../../features/documentation/admin/api/adminApi';

const createMockAxiosError = (message, { code, config, response } = {}) => {
  const err = new Error(message);
  err.isAxiosError = true;
  if (code) err.code = code;
  if (config) err.config = config;
  if (response) err.response = response;
  return err;
};

describe('admin/api/adminApi standardized response handling', () => {
  const originalAdapter = apiClient.defaults.adapter;

  beforeEach(() => {
    resetAuthUnauthorizedLock();
    setUseMock(false);
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    setUseMock(true);
    jest.restoreAllMocks();
  });

  test('unwraps canonical { success: true, data, meta? } for admin spaces, reassign, delete, and members', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => {
      if (config.url === '/airost/doc/admin/spaces') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: {
              spaces: [{ _id: 'space-1', title: 'Admin Space', documentCount: 3 }],
              page: 2,
              limit: 10,
              total: 15,
            },
          },
        };
      }
      if (config.url === '/airost/doc/admin/spaces/space-1/owner') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: { space: { _id: 'space-1', createdBy: '65f29d20c571c48201a22222' } },
          },
        };
      }
      if (config.url === '/airost/doc/spaces/space-1' && config.method === 'delete') {
        return {
          status: 204,
          statusText: 'No Content',
          headers: {},
          config,
          data: '',
        };
      }
      if (config.url === '/user/users') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: [{ _id: '65f29d20c571c48201a22222', name: 'Bob', email: 'bob@example.com' }],
          },
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    });

    await expect(getAdminSpaces({ page: 2, limit: 10, q: 'Admin' })).resolves.toEqual({
      spaces: [{ _id: 'space-1', title: 'Admin Space', documentCount: 3 }],
      page: 2,
      limit: 10,
      total: 15,
    });

    await expect(
      reassignSpaceOwner('space-1', '65f29d20c571c48201a22222')
    ).resolves.toEqual({
      space: { _id: 'space-1', createdBy: '65f29d20c571c48201a22222' },
    });

    await expect(deleteSpace('space-1')).resolves.toBeNull();

    await expect(listMembers()).resolves.toEqual([
      { _id: '65f29d20c571c48201a22222', name: 'Bob', email: 'bob@example.com' },
    ]);
  });

  test('preserves pagination from meta when data is an array', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: {
        success: true,
        data: [{ _id: 'space-2', title: 'Meta Paginated' }],
        meta: { page: 3, limit: 5, total: 22 },
      },
    }));

    await expect(getAdminSpaces({ page: 3, limit: 5 })).resolves.toEqual({
      spaces: [{ _id: 'space-2', title: 'Meta Paginated' }],
      page: 3,
      limit: 5,
      total: 22,
    });
  });

  test('normalizes 403 forbidden error envelope from admin endpoint', async () => {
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
            error: {
              code: 'FORBIDDEN',
              message: 'Only platform admins can access administrative spaces oversight',
            },
          },
        },
      });
    });

    await expect(getAdminSpaces()).rejects.toMatchObject({
      isNormalizedApiError: true,
      status: 403,
      code: 'FORBIDDEN',
      message: 'Only platform admins can access administrative spaces oversight',
    });
  });
});
