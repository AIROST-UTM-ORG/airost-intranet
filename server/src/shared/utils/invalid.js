const AppError = require('../errors/AppError');
const { BAD_REQUEST } = require('../constants/httpStatus');

const invalid = (
  message,
  status = BAD_REQUEST,
  code = 'VALIDATION_ERROR',
  details = null,
) => {
  throw new AppError(status, code, message, details);
};

module.exports = invalid;
