import apiClient, {
  apiRequest,
  resetAuthUnauthorizedLock,
} from './client';
import { normalizeResponse } from './normalizeResponse';
import { normalizeError } from './normalizeError';

export {
  apiClient,
  apiRequest,
  normalizeResponse,
  normalizeError,
  resetAuthUnauthorizedLock,
};

export default apiClient;
