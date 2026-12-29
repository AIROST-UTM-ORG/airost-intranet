import { apiRequest } from '../../../shared/api';

const createMalformedResponseError = (message) => {
  const error = new Error(message);
  error.name = 'ApiError';
  error.status = null;
  error.code = 'MALFORMED_RESPONSE';
  error.details = null;
  error.cause = null;
  error.normalizedMessage = message;
  error.isNormalizedApiError = true;
  return error;
};

export const fetchUsers = async (params, config = {}) => {
  const { data, meta } = await apiRequest({
    ...config,
    method: 'GET',
    url: '/user/users',
    params,
  });

  if (data === null) {
    return { data: [], meta };
  }

  if (!Array.isArray(data)) {
    throw createMalformedResponseError(
      'Malformed API response: expected users data to be an array.'
    );
  }

  return { data, meta };
};

export const createVerifiedUser = async ({ name, email, position }, config = {}) => {
  return apiRequest({
    ...config,
    method: 'POST',
    url: '/admin/users/verified',
    data: { name, email, position },
  });
};
