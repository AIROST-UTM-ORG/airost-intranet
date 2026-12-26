const { CONFLICT } = require("../../../shared/constants/httpStatus");
const AppError = require("../../../shared/errors/AppError");

const throwConcurrentModification = () => {
  throw new AppError(
    CONFLICT,
    "CONCURRENT_MODIFICATION",
    "Project board was modified. Please reload and retry.",
  );
};

const throwProjectSetupConflict = () => {
  throw new AppError(
    CONFLICT,
    "PROJECT_SETUP_CONFLICT",
    "This project was modified by another administrator. Reload the latest project details before saving again.",
  );
};

module.exports = {
  throwConcurrentModification,
  throwProjectSetupConflict,
};