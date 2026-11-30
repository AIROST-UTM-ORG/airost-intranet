const docService = require('../services');
const asyncHandler = require('../../../shared/utils/asyncHandler');
const { validateDocSearch } = require('../validation');
const { sendError } = require('../../../shared/utils/apiResponse');

const searchDocuments = asyncHandler(async (req, res) => {
  if (!req.user) {
    return sendError(res, 401, 'UNAUTHENTICATED', 'User session is not authenticated');
  }

  const validation = validateDocSearch(req.query);
  if (!validation.valid) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed for search query', validation.details);
  }

  const result = await docService.searchDocuments(req.user, validation.data);
  return res.status(200).json(result);
});

module.exports = { searchDocuments };

