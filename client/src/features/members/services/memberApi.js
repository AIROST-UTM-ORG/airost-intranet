import apiClient from '../../../shared/api/client';

const unwrapEnvelope = (response) => {
  const payload = response?.data;
  if (payload && typeof payload === 'object' && !Array.isArray(payload) && 'data' in payload) {
    return payload.data;
  }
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