const {
  isPlainObject,
  isCanonicalSuccessEnvelope,
  isCanonicalErrorEnvelope,
  sendSuccess,
  sendError,
} = require("../../../shared/utils/apiResponse");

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
          if (target.statusCode === 204) return target.status(204).end();
          if (isCanonicalSuccessEnvelope(body) || isCanonicalErrorEnvelope(body)) {
            return target.json(body);
          }
          if (isPlainObject(body) && body.error) {
            const code =
              isPlainObject(body.error) && body.error.code
                ? body.error.code
                : "INTERNAL_ERROR";
            const message =
              typeof body.error === "string"
                ? body.error
                : isPlainObject(body.error) && typeof body.error.message === "string"
                  ? body.error.message
                  : "Request failed";
            const details = isPlainObject(body.error)
              ? body.error.details
              : undefined;
            return sendError(
              target,
              target.statusCode || 500,
              code,
              message,
              details,
            );
          }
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
  isPlainObject,
  isCanonicalSuccessEnvelope,
  isCanonicalErrorEnvelope,
  preserveLegacyResponse,
};
