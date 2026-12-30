const AppError = require('../../shared/errors/AppError');
const { NOT_FOUND } = require('../../shared/constants/httpStatus');
const { isValidObjectId } = require('../../shared/utils/validators');
const invalid = require('../../shared/utils/invalid');
const { isValidPhotoUrl, normalizeSocialUrl } = require('./member.profile.helpers');

const MAX_DIRECTORY_OFFSET = 1000000;

const DEFAULT_DIRECTORY_SORT = 'name-asc';

const DIRECTORY_SORT_OPTIONS = Object.freeze({
  'name-asc': Object.freeze({ name: 1, _id: 1 }),
  'name-desc': Object.freeze({ name: -1, _id: 1 }),
  'email-asc': Object.freeze({ email: 1, name: 1, _id: 1 }),
  'email-desc': Object.freeze({ email: -1, name: 1, _id: 1 }),
  role: Object.freeze({ 'positions.0': 1, name: 1, _id: 1 }),
  'role-asc': Object.freeze({ 'positions.0': 1, name: 1, _id: 1 }),
  'role-desc': Object.freeze({ 'positions.0': -1, name: 1, _id: 1 }),
  'year-asc': Object.freeze({ year: 1, name: 1, _id: 1 }),
  'year-desc': Object.freeze({ year: -1, name: 1, _id: 1 }),
  'course-asc': Object.freeze({ course: 1, name: 1, _id: 1 }),
  'course-desc': Object.freeze({ course: -1, name: 1, _id: 1 }),
  'createdAt-asc': Object.freeze({ createdAt: 1, _id: 1 }),
  'createdAt-desc': Object.freeze({ createdAt: -1, _id: 1 }),
  'updatedAt-asc': Object.freeze({ updatedAt: 1, _id: 1 }),
  'updatedAt-desc': Object.freeze({ updatedAt: -1, _id: 1 }),
});

const parsePositiveIntQuery = (raw, message) => {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') invalid(message);
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) invalid(message);
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) invalid(message);
  return parsed;
};

const validateGetUsers = (req) => {
  const { search, role, year, sort } = req.query;
  const page = parsePositiveIntQuery(req.query.page, 'Invalid page parameter.');
  const limit = parsePositiveIntQuery(req.query.limit, 'Invalid limit parameter.');
  if (search !== undefined && (typeof search !== 'string' || search.trim().length > 100)) 
    invalid('Invalid search parameter.');
  if (role !== undefined && (typeof role !== 'string' || !role.trim() || role.length > 80)) 
    invalid('Invalid role parameter.');
  if (year !== undefined && (typeof year !== 'string' || !year.trim() || year.length > 40)) 
    invalid('Invalid year parameter.');
  let normalizedSort;
  if (sort !== undefined) {
    if (typeof sort !== 'string') invalid('Invalid sort parameter.');
    const trimmedSort = sort.trim();
    if (!Object.prototype.hasOwnProperty.call(DIRECTORY_SORT_OPTIONS, trimmedSort)) {
      invalid('Invalid sort parameter.');
    }
    normalizedSort = trimmedSort;
  }
  if (limit !== undefined && limit > 100) 
    invalid('Invalid limit parameter.');
  if (((page ?? 1) - 1) * (limit ?? 20) > MAX_DIRECTORY_OFFSET) 
    invalid('Requested page exceeds the maximum directory offset.');
  return { search, role, year, sort: normalizedSort, page, limit };
};

const validateUpdateProfile = (req) => {
  if (!isValidObjectId(req.params.id)) throw new AppError(NOT_FOUND, 'NOT_FOUND', 'No such User');

  const body = req.body;

  if (!body || typeof body !== 'object' || Array.isArray(body)) 
    invalid('Request body must be an object.');

  const editable = ['name', 'photoUrl', 'year', 'course', 'origin', 'description', 'instagramUrl', 'linkedinUrl', 'githubUrl', 'featuredProjectIds'];

  const entries = Object.entries(body);

  if (entries.length === 0) {
    invalid('At least one editable field is required.');
  }
  
  const unsupportedFields = entries.map(([key]) => key).filter((key) => !editable.includes(key));

  if (unsupportedFields.length) {
    invalid(
      'Payload contains unsupported fields.',
      undefined,
      undefined,
      { unsupportedFields },
    );
  }

  const updates = Object.fromEntries(entries);

  if (updates.featuredProjectIds !== undefined && (!Array.isArray(updates.featuredProjectIds) || updates.featuredProjectIds.some((id) => !isValidObjectId(String(id))))) 
    invalid('featuredProjectIds must be an array of valid project ids.');
  if (updates.featuredProjectIds) 
    updates.featuredProjectIds = [...new Set(updates.featuredProjectIds.map(String))];
  if (updates.origin !== undefined && (updates.origin === null || typeof updates.origin !== 'object' || Array.isArray(updates.origin) || Object.keys(updates.origin).some((key) => !['state', 'country'].includes(key)) || ['state', 'country'].some((key) => updates.origin[key] !== undefined && (typeof updates.origin[key] !== 'string' || updates.origin[key].length > 100)))) 
    invalid('origin must contain state and country fields.');
  if (updates.name !== undefined && (typeof updates.name !== 'string' || !updates.name.trim() || updates.name.trim().length > 100)) 
    invalid('Name must be a non-empty string.');
  if (updates.year !== undefined && (typeof updates.year !== 'string' || updates.year.length > 50)) 
    invalid('Year must be a string under 50 characters.');
  if (updates.course !== undefined && (typeof updates.course !== 'string' || updates.course.length > 120)) 
    invalid('Course must be a string under 120 characters.');
  if (updates.description !== undefined && (typeof updates.description !== 'string' || updates.description.length > 1000)) 
    invalid('Description must be a string under 1000 characters.');

  if (updates.photoUrl !== undefined) {
    const value = updates.photoUrl;
    if (typeof value !== 'string') invalid('photoUrl must be a string.');
    if (!isValidPhotoUrl(value)) invalid('photoUrl must be a valid HTTP/HTTPS URL or supported image data URI.');
    updates.photoUrl = value.trim();
  }

  for (const network of ['instagram', 'linkedin', 'github']) {
    const field = `${network}Url`;
    if (updates[field] === undefined) continue;
    const normalizedUrl = normalizeSocialUrl(updates[field], network);
    if (normalizedUrl === null) invalid(`${field} must be an HTTPS profile URL for the correct platform or a valid handle.`);
    updates[field] = normalizedUrl;
  }

  return { sanitizedData: updates };
};

module.exports = {
  DEFAULT_DIRECTORY_SORT,
  DIRECTORY_SORT_OPTIONS,
  validateGetUsers,
  validateUpdateProfile,
};
