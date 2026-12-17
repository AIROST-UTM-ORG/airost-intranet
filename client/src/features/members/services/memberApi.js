import apiClient from '../../../shared/api/client';

const unwrapEnvelope = (response) => {
  const payload = response?.data;

  // Canonical API response: { success: true, data: ... }
  if (
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    'success' in payload
  ) {
    if (payload.success !== true) {
      throw new Error(
        payload.error?.message || 'API request was unsuccessful'
      );
    }

    return payload.data;
  }

  // Legacy API response
  return payload;
};

export const fetchUsers = async () => {
  const response = await apiClient.get('/user/users');
  const users = unwrapEnvelope(response);
  return Array.isArray(users) ? users : [];
};

export const createVerifiedUser = async ({ name, email, position }) => {
  const response = await apiClient.post('/admin/users/verified', { name, email, position });
  return unwrapEnvelope(response);
};