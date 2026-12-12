import apiClient from '../../../shared/api/client';
import { fetchUsers, createVerifiedUser } from '../services/memberApi';

jest.mock('../../../shared/api/client', () => {
  const mockClient = {
    get: jest.fn(),
    post: jest.fn(),
  };
  return {
    __esModule: true,
    default: mockClient,
    apiClient: mockClient,
  };
});

describe('memberApi', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('fetchUsers', () => {
    test('unwraps canonical { success, data, meta } envelope', async () => {
      const users = [
        { _id: '1', name: 'Alice', email: 'alice@example.com' },
        { _id: '2', name: 'Bob', email: 'bob@example.com' },
      ];
      apiClient.get.mockResolvedValueOnce({
        data: {
          success: true,
          data: users,
          meta: { page: 1, total: 2 },
        },
      });

      const result = await fetchUsers();

      expect(apiClient.get).toHaveBeenCalledWith('/user/users');
      expect(result).toEqual(users);
    });

    test('falls back to legacy raw array response.data', async () => {
      const users = [{ _id: '1', name: 'Alice' }];
      apiClient.get.mockResolvedValueOnce({ data: users });

      const result = await fetchUsers();

      expect(apiClient.get).toHaveBeenCalledWith('/user/users');
      expect(result).toEqual(users);
    });

    test('returns an empty array when payload is not an array', async () => {
      apiClient.get.mockResolvedValueOnce({ data: { success: true, data: null } });

      const result = await fetchUsers();

      expect(result).toEqual([]);
    });
  });

  describe('createVerifiedUser', () => {
    const payload = { name: 'Jane Doe', email: 'jane@example.com', position: 'member' };

    test('unwraps canonical { success, data } envelope', async () => {
      apiClient.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: { createStatus: 'success', user: payload },
        },
      });

      const result = await createVerifiedUser(payload);

      expect(apiClient.post).toHaveBeenCalledWith('/admin/users/verified', payload);
      expect(result).toEqual({ createStatus: 'success', user: payload });
    });

    test('falls back to legacy unwrapped response.data', async () => {
      apiClient.post.mockResolvedValueOnce({
        data: { createStatus: 'success' },
      });

      const result = await createVerifiedUser(payload);

      expect(apiClient.post).toHaveBeenCalledWith('/admin/users/verified', payload);
      expect(result).toEqual({ createStatus: 'success' });
    });
  });
});
