import apiClient, { resetAuthUnauthorizedLock } from '../../../shared/api';
import { setUseMock } from '../../../features/documentation/shared/api/mockData';
import {
  listDocuments,
  getDocument,
  createDocument,
  updateDocument,
  archiveDocument,
  restoreDocument,
  permanentlyDeleteDocument,
  searchDocuments,
} from '../../../features/documentation/documents/api/documentApi';

const createMockAxiosError = (message, { code, config, response } = {}) => {
  const err = new Error(message);
  err.isAxiosError = true;
  if (code) err.code = code;
  if (config) err.config = config;
  if (response) err.response = response;
  return err;
};

describe('documents/api/documentApi standardized response handling', () => {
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

  test('unwraps canonical envelopes for CRUD, archive, restore, permanent delete, and search', async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => {
      if (config.url === '/airost/doc/spaces/space-1/documents' && config.method === 'get') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: [
              { _id: 'doc-1', title: 'Active Doc', archived: false },
              { _id: 'doc-2', title: 'Archived Doc', archived: true },
            ],
          },
        };
      }
      if (config.url === '/airost/doc/documents/doc-1' && config.method === 'get') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, data: { _id: 'doc-1', title: 'Active Doc' } },
        };
      }
      if (config.url === '/airost/doc/spaces/space-1/documents' && config.method === 'post') {
        return {
          status: 201,
          statusText: 'Created',
          headers: {},
          config,
          data: { success: true, data: { _id: 'doc-3', title: 'Created Doc', archived: false } },
        };
      }
      if (config.url === '/airost/doc/documents/doc-1' && config.method === 'patch') {
        const parsedBody = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: { _id: 'doc-1', title: parsedBody.title || 'Active Doc', archived: Boolean(parsedBody.archived) },
          },
        };
      }
      if (config.url === '/airost/doc/documents/doc-1' && config.method === 'delete') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: { message: 'Document archived', document: { _id: 'doc-1', archived: true } },
          },
        };
      }
      if (config.url === '/airost/doc/documents/doc-1/permanent' && config.method === 'delete') {
        return {
          status: 204,
          statusText: 'No Content',
          headers: {},
          config,
          data: '',
        };
      }
      if (config.url === '/airost/doc/search') {
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: {
            success: true,
            data: { documents: [{ _id: 'doc-1', title: 'Active Doc' }] },
          },
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    });

    const activeDocs = await listDocuments('space-1', { includeArchived: false });
    expect(activeDocs).toEqual([{ _id: 'doc-1', title: 'Active Doc', archived: false }]);

    const archivedDocs = await listDocuments('space-1', { includeArchived: true });
    expect(archivedDocs).toEqual([{ _id: 'doc-2', title: 'Archived Doc', archived: true }]);

    await expect(getDocument('doc-1')).resolves.toEqual({ _id: 'doc-1', title: 'Active Doc' });
    await expect(
      createDocument('space-1', { title: 'Created Doc', url: 'https://example.com/doc' })
    ).resolves.toMatchObject({ _id: 'doc-3', archived: false });

    await expect(updateDocument('doc-1', { title: 'Renamed' })).resolves.toMatchObject({
      _id: 'doc-1',
      title: 'Renamed',
    });

    await expect(archiveDocument('doc-1')).resolves.toMatchObject({
      document: { _id: 'doc-1', archived: true },
    });

    await expect(restoreDocument('doc-1')).resolves.toMatchObject({
      _id: 'doc-1',
      archived: false,
    });

    // HTTP 204 No Content on permanent delete
    await expect(permanentlyDeleteDocument('doc-1')).resolves.toBeNull();

    await expect(searchDocuments({ q: 'Active', limit: 5 })).resolves.toEqual({
      documents: [{ _id: 'doc-1', title: 'Active Doc' }],
    });
  });

  test('preserves AbortSignal cancellation on searchDocuments and normalizes 401 errors', async () => {
    const cancelErr = createMockAxiosError('canceled', { code: 'ERR_CANCELED' });
    cancelErr.__CANCEL__ = true;

    apiClient.defaults.adapter = jest.fn(async () => {
      throw cancelErr;
    });

    await expect(searchDocuments({ q: 'design' })).rejects.toBe(cancelErr);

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
            error: { code: 'UNAUTHENTICATED', message: 'Authentication is required' },
          },
        },
      });
    });

    await expect(listDocuments('space-1')).rejects.toMatchObject({
      isNormalizedApiError: true,
      status: 401,
      code: 'UNAUTHENTICATED',
      message: 'Authentication is required',
    });
  });
});
