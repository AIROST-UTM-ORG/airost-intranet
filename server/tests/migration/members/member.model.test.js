describe('member persistence models', () => {
  test('defines User model with expected schema paths', () => {
    const User = require('../../../src/features/members/models/member.model');
    expect(User.modelName).toBe('User');
    expect(User.schema.path('name').isRequired).toBe(true);
    expect(User.schema.path('email')).toBeDefined();
    expect(User.schema.path('positions')).toBeDefined();
    expect(User.schema.path('featuredProjectIds').caster.options.ref).toBe('Project');
  });

  test('rejects a User document without its required name', () => {
    const User = require('../../../src/features/members/models/member.model');
    const validationError = new User({ email: 'missing-name@example.com' }).validateSync();

    expect(validationError).toBeDefined();
    expect(validationError.errors.name).toBeDefined();
  });
});
