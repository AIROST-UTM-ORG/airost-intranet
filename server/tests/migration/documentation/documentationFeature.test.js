const { validateSpaceCreate } = require('../../../src/features/documentation/validation/space.validation');
const { validateDocumentCreate } = require('../../../src/features/documentation/validation/document.validation');
const { validateDocSearch } = require('../../../src/features/documentation/validation/query.validation');
const {
  canUpdateSpace,
  canViewSpace,
  isAdmin,
} = require('../../../src/features/documentation/docAccess');

describe('documentation feature migration validation', () => {
  test('normalizes a valid space payload and applies link-only defaults', () => {
    const result = validateSpaceCreate({
      title: '  Engineering Handbook  ',
      description: '  Shared engineering guidance  ',
    });

    expect(result).toMatchObject({
      valid: true,
      hasInvalidId: false,
      data: {
        title: 'Engineering Handbook',
        description: 'Shared engineering guidance',
        projectId: null,
        accessType: 'all',
        updateType: 'selected',
        accessMembers: [],
        updateMembers: [],
      },
    });
  });

  test('rejects project-member permissions on a standalone space', () => {
    const result = validateSpaceCreate({
      title: 'Standalone Space',
      description: 'A standalone space',
      accessType: 'project_members',
      updateType: 'project_members',
    });

    expect(result.valid).toBe(false);
    expect(result.data).toBeNull();
    expect(result.details.map(({ field }) => field)).toEqual(['accessType', 'updateType']);
  });

  test('derives a Google Docs provider from the URL instead of trusting the submitted provider', () => {
    const result = validateDocumentCreate({
      title: '  API Design  ',
      url: ' https://docs.google.com/document/d/example/edit ',
      area: 'design',
      provider: 'external_url',
    });

    expect(result).toMatchObject({
      valid: true,
      data: {
        title: 'API Design',
        url: 'https://docs.google.com/document/d/example/edit',
        area: 'design',
        provider: 'google_doc',
      },
    });
  });

  test('rejects non-HTTPS document links', () => {
    const result = validateDocumentCreate({
      title: 'Insecure link',
      url: 'http://example.com/handbook',
    });

    expect(result.valid).toBe(false);
    expect(result.details).toEqual(expect.arrayContaining([
      expect.objectContaining({ field: 'url', message: 'Only HTTPS URLs are accepted' }),
    ]));
  });

  test('trims search input and defaults the result limit', () => {
    expect(validateDocSearch({ q: '  auth  ' })).toMatchObject({
      valid: true,
      data: { q: 'auth', limit: 10 },
    });
  });
});

describe('documentation feature migration access rules', () => {
  const user = (id) => ({ _id: id, positions: ['member'] });

  test('allows selected viewers to view but not update a space', async () => {
    const selectedViewer = user('selected-viewer');
    const space = {
      createdBy: 'space-owner',
      projectId: null,
      accessType: 'selected',
      accessMembers: ['selected-viewer'],
      updateType: 'selected',
      updateMembers: ['selected-editor'],
    };

    await expect(canViewSpace(selectedViewer, space)).resolves.toBe(true);
    await expect(canUpdateSpace(selectedViewer, space)).resolves.toBe(false);
  });

  test('grants view access to a selected editor even when they are not on the viewer list', async () => {
    const selectedEditor = user('selected-editor');
    const space = {
      createdBy: 'space-owner',
      projectId: null,
      accessType: 'selected',
      accessMembers: [],
      updateType: 'selected',
      updateMembers: ['selected-editor'],
    };

    await expect(canViewSpace(selectedEditor, space)).resolves.toBe(true);
    await expect(canUpdateSpace(selectedEditor, space)).resolves.toBe(true);
  });

  test('recognizes the platform admin role using the shared role value', () => {
    expect(isAdmin({ positions: ['admin'] })).toBe(true);
    expect(isAdmin({ positions: ['member'] })).toBe(false);
  });
});
