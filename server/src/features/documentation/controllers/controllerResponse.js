const { sendSuccess, sendError } = require("../../../shared/utils/apiResponse");

const isLegacyDocumentationRequest = (req) => ['/airost/doc', '/doc'].includes(req.baseUrl);

const preserveLegacyResponse = (handler) => async (req, res, next) => {
  const legacy = isLegacyDocumentationRequest(req);
  const response = new Proxy(res, {
    get(target, property) {
      if (property === "status")
        return (status) => {
          target.status(status);
          return response;
        };
      if (property === "json")
        return (body) => {
          if (legacy) return target.json(body);
          if (body && body.error)
            return sendError(
              target,
              target.statusCode || 500,
              body.error.code || "INTERNAL_ERROR",
              body.error.message || "Request failed",
              body.error.details,
            );
          return sendSuccess(target, body, target.statusCode || 200);
        };
      return Reflect.get(target, property, target);
    },
  });
  try {
    return await handler(req, response, next);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  isLegacyDocumentationRequest,
  preserveLegacyResponse,
};
