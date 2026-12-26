const repository = require('./member.repository');
const { formatUser, formatUsers } = require('./member.formatter');
const { DEFAULT_DIRECTORY_SORT, DIRECTORY_SORT_OPTIONS } = require('./member.validation');
const isAdmin = require('../../shared/utils/isAdmin');
const { escapeRegex } = require('../../shared/utils/validators');
const AppError = require('../../shared/errors/AppError');
const { FORBIDDEN, NOT_FOUND } = require('../../shared/constants/httpStatus');

const buildFilter = ({ search, role, year }) => {
  const filter = { isActive: true };
  if (search?.trim()) {
    const term = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [
      { name: term },
      { email: term },
      { course: term },
      { year: term },
      { positions: term },
    ];
  }
  if (role !== undefined) 
    filter.positions = role.trim();
  if (year !== undefined) 
    filter.year = year.trim();
  return filter;
};

const resolveSort = (sort) => (
  typeof sort === 'string' && Object.prototype.hasOwnProperty.call(DIRECTORY_SORT_OPTIONS, sort)
    ? DIRECTORY_SORT_OPTIONS[sort]
    : DIRECTORY_SORT_OPTIONS[DEFAULT_DIRECTORY_SORT]
);

const getUsers = async ({ search, role, year, sort, page, limit } = {}) => {
  const filter = buildFilter({ search, role, year });
  const currentPage = page ?? 1;
  const pageSize = limit ?? 20;
  const sortSpec = resolveSort(sort);
  const [users, total] = await Promise.all([
    repository.findDirectoryUsers(filter, {
      skip: (currentPage - 1) * pageSize,
      limit: pageSize,
      sort: sortSpec,
    }),
    repository.countDirectoryUsers(filter),
  ]);
  return { data: formatUsers(users), meta: { page: currentPage, limit: pageSize, total } };
};

const updateProfile = async (id, updates, caller) => {
  if (caller?._id?.toString().toLowerCase() !== id.toLowerCase() && !isAdmin(caller)) 
    throw new AppError(FORBIDDEN, 'FORBIDDEN', 'You do not have permission to modify this profile');
  const user = await repository.findByIdAndUpdate(id, updates);
  if (!user) throw new AppError(NOT_FOUND, 'NOT_FOUND', 'Not found');
  return formatUser(user);
};

const createVerifiedUser = async ({ name, email, position }) => {
  const normalizedEmail = typeof email === 'string' ? email.toLowerCase().trim() : email;
  const normalizedName = typeof name === 'string' ? name.trim() : name;
  const normalizedPosition = typeof position === 'string' ? position.toLowerCase().trim() : position;

  const result = await repository.upsertVerifiedUser({
    name: normalizedName,
    email: normalizedEmail,
    position: normalizedPosition,
  });

  const status = result?.upsertedCount > 0 ? 201 : 200;
  return { status, data: { createStatus: 'success' } };
};

module.exports = { getUsers, updateProfile, isAdmin, createVerifiedUser };
