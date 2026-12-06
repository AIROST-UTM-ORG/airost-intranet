const { CONFLICT } = require("../../../shared/constants/httpStatus");
const AppError = require("../../../shared/errors/AppError");

const throwConcurrentModification = () => {
  throw new AppError(
    CONFLICT,
    "CONCURRENT_MODIFICATION",
    "Project board was modified. Please reload and retry.",
  );
};

module.exports = {
  throwConcurrentModification,
};