jest.mock('../../../src/features/members/member.repository', () => ({
  findDirectoryUsers: jest.fn(),
  countDirectoryUsers: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  findUserByEmail: jest.fn(),
  addPositionToUser: jest.fn(),
  createUser: jest.fn(),
  upsertVerifiedUser: jest.fn(),
}));

const repository = require('../../../src/features/members/member.repository');
const service = require('../../../src/features/members/member.service');
const { PLATFORM_ROLES } = require('../../../src/shared/constants/roles');

describe('member service behavior', () => {
  beforeEach(() => jest.resetAllMocks());

  test('returns a paginated directory with a total count for explicit pagination', async () => {
    repository.findDirectoryUsers.mockResolvedValue([{ name: 'Ada', positions: ['member'] }]);
    repository.countDirectoryUsers.mockResolvedValue(41);

    const result = await service.getUsers({ page: 1, limit: 20 });

    expect(result).toEqual({
      data: [expect.objectContaining({ name: 'Ada', positions: ['member'] })],
      meta: { page: 1, limit: 20, total: 41 },
    });
    expect(repository.findDirectoryUsers).toHaveBeenCalledWith(
      { isActive: true },
      { skip: 0, limit: 20, sort: { name: 1, _id: 1 } },
    );
  });

  test('returns the default directory page when called without options', async () => {
    repository.findDirectoryUsers.mockResolvedValue([]);
    repository.countDirectoryUsers.mockResolvedValue(0);

    await expect(service.getUsers()).resolves.toEqual({
      data: [],
      meta: { page: 1, limit: 20, total: 0 },
    });
    expect(repository.findDirectoryUsers).toHaveBeenCalledWith(
      { isActive: true },
      { skip: 0, limit: 20, sort: { name: 1, _id: 1 } },
    );
  });

  test('applies search across all directory fields, role, year, sort, and requested page', async () => {
    repository.findDirectoryUsers.mockResolvedValue([]);
    repository.countDirectoryUsers.mockResolvedValue(0);

    const result = await service.getUsers({
      search: 'a.*',
      role: 'admin',
      year: 'Year 3',
      sort: 'year-desc',
      page: 3,
      limit: 7,
    });

    const [filter, pagination] = repository.findDirectoryUsers.mock.calls[0];
    expect(filter.isActive).toBe(true);
    expect(filter.positions).toBe('admin');
    expect(filter.year).toBe('Year 3');
    expect(filter.$or.map((condition) => Object.keys(condition)[0])).toEqual([
      'name',
      'email',
      'course',
      'year',
      'positions',
    ]);
    expect(filter.$or.every((condition) => Object.values(condition)[0].test('a.*'))).toBe(true);
    expect(filter.$or.every((condition) => !Object.values(condition)[0].test('aaaa'))).toBe(true);
    expect(pagination).toEqual({ skip: 14, limit: 7, sort: { year: -1, name: 1, _id: 1 } });
    expect(result.meta).toEqual({ page: 3, limit: 7, total: 0 });
  });

  test('falls back to the default sort when an unknown or prototype sort key reaches the service', async () => {
    repository.findDirectoryUsers.mockResolvedValue([]);
    repository.countDirectoryUsers.mockResolvedValue(0);

    await service.getUsers({ sort: 'constructor' });

    expect(repository.findDirectoryUsers).toHaveBeenCalledWith(
      { isActive: true },
      { skip: 0, limit: 20, sort: { name: 1, _id: 1 } },
    );
  });

  test('propagates repository failures so the HTTP error middleware can handle them', async () => {
    const error = new Error('database unavailable');
    repository.countDirectoryUsers.mockRejectedValue(error);
    await expect(service.getUsers({})).rejects.toBe(error);
  });

  test('allows a member to update their own profile and returns a formatted persisted profile', async () => {
    const user = {
      _id: '507f1f77bcf86cd799439011',
      name: 'After',
      googleId: 'private-google-id',
      featuredProjectIds: [{ _id: 'project-id', title: 'Featured project' }],
      save: jest.fn(),
    };
    repository.findByIdAndUpdate.mockResolvedValue(user);

    const result = await service.updateProfile(user._id, { name: 'After' }, { _id: user._id, positions: ['member'] });

    expect(repository.findByIdAndUpdate).toHaveBeenCalledWith(user._id, { name: 'After' });
    expect(user.save).not.toHaveBeenCalled();
    expect(result).toEqual(expect.objectContaining({ name: 'After' }));
    expect(result).not.toHaveProperty('googleId');
    expect(result).not.toHaveProperty('__v');
    expect(result.featuredProjectIds).toEqual([{ _id: 'project-id', title: 'Featured project' }]);
  });

  test('allows a case-insensitive platform admin to update another profile', async () => {
    const user = { _id: '507f1f77bcf86cd799439012', name: 'After', save: jest.fn() };
    repository.findByIdAndUpdate.mockResolvedValue(user);
    await service.updateProfile(user._id, { name: 'After' }, { _id: '507f1f77bcf86cd799439013', positions: ['AdMiN'] });
    expect(repository.findByIdAndUpdate).toHaveBeenCalledWith(user._id, { name: 'After' });
    expect(user.save).not.toHaveBeenCalled();
  });

  test('rejects a non-admin changing another member before reading or writing the target', async () => {
    await expect(service.updateProfile('507f1f77bcf86cd799439011', { name: 'Intruder' }, {
      _id: '507f1f77bcf86cd799439012', positions: ['member'],
    })).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(repository.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  test('returns a not found error when an authorized target does not exist', async () => {
    repository.findByIdAndUpdate.mockResolvedValue(null);
    await expect(service.updateProfile('507f1f77bcf86cd799439011', {}, { _id: '507f1f77bcf86cd799439011' }))
      .rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  test('propagates a profile persistence failure instead of returning success', async () => {
    const error = new Error('profile persistence failed');
    repository.findByIdAndUpdate.mockRejectedValue(error);

    await expect(service.updateProfile('507f1f77bcf86cd799439011', { name: 'Updated' }, { _id: '507f1f77bcf86cd799439011' }))
      .rejects.toBe(error);
  });

  describe('isAdmin', () => {
    test('recognizes platform admin role using PLATFORM_ROLES.ADMIN with case-insensitivity and trimming', () => {
      expect(PLATFORM_ROLES.ADMIN).toBe('admin');

      // Valid variations of admin
      expect(service.isAdmin({ positions: ['member', 'ADMIN'] })).toBe(true);
      expect(service.isAdmin({ positions: ['  admin  '] })).toBe(true);
      expect(service.isAdmin({ positions: ['\tAdMiN\n'] })).toBe(true);
      expect(service.isAdmin({ position: 'ADMIN' })).toBe(true);
      expect(service.isAdmin({ position: '  admin  ' })).toBe(true);
      expect(service.isAdmin({ position: 'AdMiN' })).toBe(true);
      expect(service.isAdmin({ positions: 'admin' })).toBe(true);

      // Mixed array with non-string and null elements
      expect(service.isAdmin({ positions: [null, undefined, 123, 'ADMIN', false] })).toBe(true);
    });

    test('rejects non-admin roles and near-matches', () => {
      // Other roles
      expect(service.isAdmin({ positions: ['project lead'] })).toBe(false);
      expect(service.isAdmin({ positions: ['advisor'] })).toBe(false);
      expect(service.isAdmin({ positions: ['member', 'developer'] })).toBe(false);
      expect(service.isAdmin({ position: 'project lead' })).toBe(false);
      expect(service.isAdmin({ position: 'advisor' })).toBe(false);

      // Substrings or near matches
      expect(service.isAdmin({ positions: ['administrator'] })).toBe(false);
      expect(service.isAdmin({ positions: ['sysadmin'] })).toBe(false);
      expect(service.isAdmin({ positions: ['admin_user'] })).toBe(false);
      expect(service.isAdmin({ positions: ['not-admin'] })).toBe(false);
      expect(service.isAdmin({ position: 'administrator' })).toBe(false);

      // Empty or invalid values
      expect(service.isAdmin(null)).toBe(false);
      expect(service.isAdmin(undefined)).toBe(false);
      expect(service.isAdmin({})).toBe(false);
      expect(service.isAdmin({ positions: [] })).toBe(false);
      expect(service.isAdmin({ positions: [''] })).toBe(false);
      expect(service.isAdmin({ positions: ['   '] })).toBe(false);
      expect(service.isAdmin({ position: '' })).toBe(false);
      expect(service.isAdmin({ position: 123 })).toBe(false);
      expect(service.isAdmin({ positions: [123, null] })).toBe(false);
    });
  });

  describe('createVerifiedUser', () => {
    test('returns 200 when atomic upsert updates an existing user', async () => {
      repository.upsertVerifiedUser.mockResolvedValue({ upsertedCount: 0, matchedCount: 1, modifiedCount: 1 });

      const result = await service.createVerifiedUser({
        name: 'Existing',
        email: 'exist@example.com',
        position: 'admin',
      });

      expect(repository.upsertVerifiedUser).toHaveBeenCalledWith({
        name: 'Existing',
        email: 'exist@example.com',
        position: 'admin',
      });
      expect(result).toEqual({ status: 200, data: { createStatus: 'success' } });
    });

    test('normalizes email, name, and position before calling upsertVerifiedUser', async () => {
      repository.upsertVerifiedUser.mockResolvedValue({ upsertedCount: 0, matchedCount: 1, modifiedCount: 1 });

      const result = await service.createVerifiedUser({
        name: '  Existing  ',
        email: '  EXIST@EXAMPLE.COM  ',
        position: '  Admin  ',
      });

      expect(repository.upsertVerifiedUser).toHaveBeenCalledWith({
        name: 'Existing',
        email: 'exist@example.com',
        position: 'admin',
      });
      expect(result).toEqual({ status: 200, data: { createStatus: 'success' } });
    });

    test('returns 201 when atomic upsert creates a new placeholder user', async () => {
      repository.upsertVerifiedUser.mockResolvedValue({ upsertedCount: 1, matchedCount: 0 });

      const result = await service.createVerifiedUser({
        name: 'New Person',
        email: 'new@example.com',
        position: 'member',
      });

      expect(repository.upsertVerifiedUser).toHaveBeenCalledWith({
        name: 'New Person',
        email: 'new@example.com',
        position: 'member',
      });
      expect(result).toEqual({ status: 201, data: { createStatus: 'success' } });
    });

    test('propagates repository failures during createVerifiedUser', async () => {
      const error = new Error('Database write failed');
      repository.upsertVerifiedUser.mockRejectedValue(error);

      await expect(service.createVerifiedUser({
        name: 'New Person',
        email: 'new@example.com',
        position: 'member',
      })).rejects.toThrow('Database write failed');
    });
  });
});
