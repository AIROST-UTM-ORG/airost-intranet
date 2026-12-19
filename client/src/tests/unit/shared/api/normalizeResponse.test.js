import { normalizeResponse } from '../../../../shared/api/normalizeResponse';

describe('shared/api/normalizeResponse', () => {
  test('unwraps standard { success: true, data } envelope with undefined meta', () => {
    const response = {
      status: 200,
      data: {
        success: true,
        data: { id: 'proj-1', title: 'Airost' },
      },
    };

    expect(normalizeResponse(response)).toEqual({
      data: { id: 'proj-1', title: 'Airost' },
      meta: undefined,
    });
  });

  test('preserves meta exactly as provided', () => {
    const meta = { page: 2, limit: 20, total: 55 };
    const response = {
      status: 200,
      data: {
        success: true,
        data: [{ id: 1 }],
        meta,
      },
    };

    const result = normalizeResponse(response);
    expect(result.data).toEqual([{ id: 1 }]);
    expect(result.meta).toBe(meta);

    const nullMetaResponse = {
      status: 200,
      data: { success: true, data: 'ok', meta: null },
    };
    expect(normalizeResponse(nullMetaResponse)).toEqual({
      data: 'ok',
      meta: null,
    });
  });

  test.each([
    ['false', false],
    ['0', 0],
    ['null', null],
    ['empty string', ''],
    ['empty array', []],
  ])('preserves valid falsy data payload: %s', (_label, value) => {
    const response = {
      status: 200,
      data: {
        success: true,
        data: value,
      },
    };

    expect(normalizeResponse(response)).toEqual({
      data: value,
      meta: undefined,
    });
  });

  test('returns { data: null, meta: undefined } for HTTP 204 without inspecting body', () => {
    expect(normalizeResponse({ status: 204, data: '' })).toEqual({
      data: null,
      meta: undefined,
    });
    expect(normalizeResponse({ status: 204, data: undefined })).toEqual({
      data: null,
      meta: undefined,
    });
    expect(normalizeResponse({ status: 204, data: 'ignored-payload' })).toEqual({
      data: null,
      meta: undefined,
    });
  });

  test('normalizes backend error envelope returned with a 2xx status', () => {
    const response = {
      status: 200,
      data: {
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: 'Item already exists',
          details: [{ field: 'slug' }],
        },
      },
    };

    let caught;
    try {
      normalizeResponse(response);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught.isNormalizedApiError).toBe(true);
    expect(caught.status).toBe(200);
    expect(caught.code).toBe('DUPLICATE_ENTRY');
    expect(caught.message).toBe('Item already exists');
    expect(caught.normalizedMessage).toBe('Item already exists');
    expect(caught.details).toEqual([{ field: 'slug' }]);
  });

  test.each([
    ['missing data key', { status: 200, data: { success: true } }],
    ['success is false without error', { status: 200, data: { success: false, data: {} } }],
    ['success is non-boolean truthy', { status: 200, data: { success: 'true', data: {} } }],
    ['HTML string body', { status: 200, data: '<html><body>Not JSON</body></html>' }],
    ['primitive number body', { status: 200, data: 42 }],
    ['array body', { status: 200, data: [{ id: 1 }] }],
    ['null body on 200', { status: 200, data: null }],
    ['undefined response', undefined],
  ])('throws normalized MALFORMED_RESPONSE for %s', (_label, response) => {
    let caught;
    try {
      normalizeResponse(response);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(Error);
    expect(caught.isNormalizedApiError).toBe(true);
    expect(caught.code).toBe('MALFORMED_RESPONSE');
    expect(caught.status).toBe(response?.status ?? null);
    expect(typeof caught.message).toBe('string');
    expect(caught.message.length).toBeGreaterThan(0);
    expect(caught.normalizedMessage).toBe(caught.message);
    expect(caught.details).toBeNull();
    expect(caught.cause).toBe(response);
  });
});
