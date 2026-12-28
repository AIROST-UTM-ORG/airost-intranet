import {
  apiRequest,
  normalizeResponse,
  normalizeError,
} from "../../../../shared/api";

const DOC_TIMEOUT_MS = 10000;

const withDocConfig = (config = {}) => ({
  timeout: DOC_TIMEOUT_MS,
  ...config,
  headers: {
    Accept: "application/json",
    ...(config.headers || {}),
  },
});

/**
 * Shared documentation request helper backed by #129's centralized apiRequest.
 * Applies documentation defaults (timeout + Accept header), returns `{ data, meta }`
 * on success, preserves Axios/AbortSignal cancellations, and rejects with normalized
 * ApiError instances on failure.
 */
export const docApiRequest = (config) => apiRequest(withDocConfig(config));

/**
 * Convenience method wrapper over `docApiRequest` for documentation subdomain APIs.
 * Every method resolves to `{ data, meta }`.
 */
export const realApiClient = {
  get: (url, config) => docApiRequest({ ...config, method: "get", url }),
  delete: (url, config) => docApiRequest({ ...config, method: "delete", url }),
  post: (url, data, config) => docApiRequest({ ...config, method: "post", url, data }),
  put: (url, data, config) => docApiRequest({ ...config, method: "put", url, data }),
  patch: (url, data, config) => docApiRequest({ ...config, method: "patch", url, data }),
  request: (config) => docApiRequest(config),
};

export { normalizeResponse, normalizeError };

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Creates a normalized ApiError-compatible error object for mock mode and local validation.
 */
export const createError = (status, code, message, details = []) => {
  const err = new Error(message);
  err.name = "ApiError";
  err.status = status;
  err.code = code;
  err.details = details;
  err.normalizedMessage = message;
  err.isNormalizedApiError = true;
  err.response = {
    status,
    data: {
      success: false,
      error: {
        code,
        message,
        details,
      },
    },
  };
  return err;
};

/**
 * Extracts a consistent `{ message, code, details }` shape from normalized ApiError
 * instances while remaining compatible with legacy/mock error objects.
 */
export const extractError = (err, defaultMsg = "Operation failed") => {
  const errData = err?.response?.data?.error;
  const message =
    (typeof err?.normalizedMessage === "string" && err.normalizedMessage.trim()) ||
    (typeof errData?.message === "string" && errData.message.trim()) ||
    (typeof err?.message === "string" && err.message.trim()) ||
    defaultMsg;
  const code = err?.code || errData?.code;
  const rawDetails = err?.details ?? errData?.details;
  const details = Array.isArray(rawDetails) ? rawDetails : [];

  return {
    message,
    code,
    details,
  };
};

export const fetchActiveMembers = async () => {
  const { data: users } = await docApiRequest({
    method: "get",
    url: "/user/users",
  });
  if (!Array.isArray(users)) {
    throw createError(500, "INTERNAL_ERROR", "Failed to fetch members: invalid response format");
  }
  return users
    .map((u) => ({
      _id: u._id || u.id,
      name: u.name || u.email || "Member",
      email: u.email,
    }))
    .filter((u) => u._id && /^[0-9a-fA-F]{24}$/.test(String(u._id)));
};
