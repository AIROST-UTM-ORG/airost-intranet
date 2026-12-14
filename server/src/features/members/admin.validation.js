const invalid = require('../../shared/utils/invalid');
const { PLATFORM_ROLES } = require('../../shared/constants/roles');

const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const ALLOWED_KEYS = ['name', 'email', 'position'];
const ASSIGNABLE_POSITIONS = Object.freeze(Object.values(PLATFORM_ROLES));

const validateCreateVerifiedUser = (req) => {
  const body = req?.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    invalid('Request body must be an object.');
  }

  const extraKeys = Object.keys(body).filter((key) => !ALLOWED_KEYS.includes(key));
  if (extraKeys.length > 0) {
    invalid(
      'Payload contains unsupported fields.',
      undefined,
      undefined,
      { unsupportedFields: extraKeys },
    );
  }

  const { name, email, position } = body;

  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
    invalid('Name must be a non-empty string under 100 characters.');
  }

  if (typeof email !== 'string' || !email.trim() || email.trim().length > 254 || !EMAIL_REGEX.test(email.trim())) {
    invalid('Email must be a valid email address.');
  }

  const normalizedPosition = typeof position === 'string' ? position.trim().toLowerCase() : '';
  if (!normalizedPosition || !ASSIGNABLE_POSITIONS.includes(normalizedPosition)) {
    invalid(`Position must be one of: ${ASSIGNABLE_POSITIONS.join(', ')}.`);
  }

  return {
    sanitizedData: {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      position: normalizedPosition,
    },
  };
};

module.exports = {
  ASSIGNABLE_POSITIONS,
  validateCreateVerifiedUser,
};
