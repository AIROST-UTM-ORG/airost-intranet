describe('member persistence models', () => {
  test('defines User model with expected schema paths', () => {
    const User = require('../../../src/features/members/models/member.model');
    expect(User.modelName).toBe('User');
    expect(User.schema.path('name').isRequired).toBe(true);
    expect(User.schema.path('email')).toBeDefined();
    expect(User.schema.path('positions')).toBeDefined();
    expect(User.schema.path('featuredProjectIds').caster.options.ref).toBe('Project');
  });

  test('defines VerifiedUser model with expected schema paths', () => {
    const VerifiedUser = require('../../../src/features/members/models/verifiedUser.model');
    expect(VerifiedUser.modelName).toBe('VerifiedUser');
    expect(VerifiedUser.schema.path('email').isRequired).toBe(true);
    expect(VerifiedUser.schema.path('name').isRequired).toBe(true);
    expect(VerifiedUser.schema.path('position').isRequired).toBe(true);
  });

  test('rejects a User document without its required name', () => {
    const User = require('../../../src/features/members/models/member.model');
    const validationError = new User({ email: 'missing-name@example.com' }).validateSync();

    expect(validationError).toBeDefined();
    expect(validationError.errors.name).toBeDefined();
  });
});
