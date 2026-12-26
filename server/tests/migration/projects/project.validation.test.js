const AppError = require('../../../src/shared/errors/AppError');
const {
  validateCreateOrUpdateProjectBoard,
  validateProjectIdParam,
  validateTaskHistoryParams,
  validateUpdateProjectSetup,
  validateUpdateTask,
} = require('../../../src/features/projects/project.validation');

describe('project request validation', () => {
  test('normalizes project IDs and strips client-controlled task ownership fields', () => {
    const result = validateCreateOrUpdateProjectBoard({
      body: {
        projectId: '12',
        tasks: [{
          task_id: '  task-1  ',
          title: 'Task title',
          createdBy: 'spoofed@example.com',
          _id: 'untrusted-subdocument-id',
        }],
      },
    });

    expect(result.sanitizedData).toEqual({
      projectId: 12,
      tasks: [{ task_id: 'task-1', title: 'Task title' }],
    });
  });

  test('rejects missing, blank, and duplicate task IDs', () => {
    const invalidPayloads = [
      { projectId: 1, tasks: [{ title: 'No ID' }] },
      { projectId: 1, tasks: [{ task_id: '  ' }] },
      { projectId: 1, tasks: [{ task_id: 'same' }, { task_id: 'same' }] },
    ];

    for (const body of invalidPayloads) {
      expect(() => validateCreateOrUpdateProjectBoard({ body })).toThrow(AppError);
      try {
        validateCreateOrUpdateProjectBoard({ body });
      } catch (error) {
        expect(error.code).toBe('VALIDATION_ERROR');
      }
    }
  });

  test('accepts only editable task fields and strips forged ownership from single-task updates', () => {
    const result = validateUpdateTask({
      body: {
        projectId: 4,
        changedBy: 'spoofed-actor',
        tasks: {
          task_id: 'task-4',
          title: 'Updated title',
          createdBy: 'spoofed-owner',
          _id: 'spoofed-id',
        },
      },
    });

    expect(result.sanitizedData).toEqual({
      projectId: 4,
      tasks: { task_id: 'task-4', title: 'Updated title' },
    });
    expect(() => validateUpdateTask({
      body: { projectId: 4, tasks: { task_id: 'task-4', positions: ['admin'] } },
    })).toThrow(AppError);
  });

  test.each(['abc', '1.5', '0', '-2', '9007199254740992'])(
    'rejects invalid route project ID %s',
    (projectId) => {
      expect(() => validateProjectIdParam('projectId')({ params: { projectId } })).toThrow(AppError);
      expect(() => validateProjectIdParam()({ params: { projectId } })).toThrow(AppError);
    },
  );

  test('reads projectId from route params for project setup updates', () => {
    const result = validateUpdateProjectSetup({
      params: { projectId: '15' },
      body: { title: '  Updated Title  ', version: 2 },
    });
    expect(result.sanitizedData).toEqual({ projectId: 15, version: 2, title: 'Updated Title' });
  });

  test('validates project setup version as a required non-negative integer', () => {
    const result = validateUpdateProjectSetup({
      params: { projectId: '7' },
      body: { title: '  Updated Project  ', version: 0 },
    });

    expect(result.sanitizedData).toEqual({
      projectId: 7,
      version: 0,
      title: 'Updated Project',
    });

    for (const invalidVersion of [undefined, null, -1, 1.5, '0', NaN, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => validateUpdateProjectSetup({
        params: { projectId: '7' },
        body: { title: 'Updated Project', version: invalidVersion },
      })).toThrow(AppError);
    }
  });

  test('supports canonical route projectId on board mutations and rejects body mismatches', () => {
    const withoutBodyId = validateCreateOrUpdateProjectBoard({
      params: { projectId: '9' },
      body: { tasks: [{ task_id: 'task-1', title: 'Board task' }] },
    });
    expect(withoutBodyId.sanitizedData).toEqual({
      projectId: 9,
      tasks: [{ task_id: 'task-1', title: 'Board task' }],
    });

    const withMatchingBodyId = validateCreateOrUpdateProjectBoard({
      params: { projectId: '9' },
      body: { projectId: 9, tasks: [] },
    });
    expect(withMatchingBodyId.sanitizedData).toEqual({ projectId: 9, tasks: [] });

    expect(() => validateCreateOrUpdateProjectBoard({
      params: { projectId: '9' },
      body: { projectId: 10, tasks: [] },
    })).toThrow(AppError);
  });

  test('validates canonical single-task updates with flat or wrapped bodies and rejects mismatches', () => {
    const flat = validateUpdateTask({
      params: { projectId: '7', taskId: 'task-7' },
      body: { title: 'Renamed', column: 'In Progress', createdBy: 'spoofed' },
    });
    expect(flat.sanitizedData).toEqual({
      projectId: 7,
      tasks: { task_id: 'task-7', title: 'Renamed', column: 'In Progress' },
    });

    const wrapped = validateUpdateTask({
      params: { projectId: '7', taskId: 'task-7' },
      body: { projectId: 7, tasks: { title: 'Wrapped Rename' } },
    });
    expect(wrapped.sanitizedData).toEqual({
      projectId: 7,
      tasks: { task_id: 'task-7', title: 'Wrapped Rename' },
    });

    expect(() => validateUpdateTask({
      params: { projectId: '7', taskId: 'task-7' },
      body: { task_id: 'other-task', title: 'Mismatch' },
    })).toThrow(AppError);

    expect(() => validateUpdateTask({
      params: { projectId: '7', taskId: 'task-7' },
      body: { projectId: 8, title: 'Mismatch' },
    })).toThrow(AppError);

    expect(() => validateUpdateTask({
      params: { projectId: '7', taskId: 'task-7' },
      body: { title: 'Bad field', positions: ['admin'] },
    })).toThrow(AppError);
  });

  test('validates canonical and legacy task history route params', () => {
    expect(validateTaskHistoryParams({ params: { projectId: '3', taskId: ' task-9 ' } }).sanitizedData)
      .toEqual({ projectId: 3, taskId: 'task-9' });
    expect(validateTaskHistoryParams({ params: { taskId: 'task-9' } }).sanitizedData)
      .toEqual({ taskId: 'task-9' });
    expect(() => validateTaskHistoryParams({ params: { projectId: 'bad', taskId: 'task-9' } }))
      .toThrow(AppError);
    expect(() => validateTaskHistoryParams({ params: { projectId: '3', taskId: '   ' } }))
      .toThrow(AppError);
  });

  test('accepts valid startDate, dueDate, and null values on tasks', () => {
    const result = validateCreateOrUpdateProjectBoard({
      body: {
        projectId: 7,
        tasks: [{
          task_id: 'task-dates',
          startDate: '2025-02-01',
          dueDate: '2025-02-10',
        }],
      },
    });
    expect(result.sanitizedData.tasks[0]).toEqual({
      task_id: 'task-dates',
      startDate: '2025-02-01',
      dueDate: '2025-02-10',
    });

    const cleared = validateUpdateTask({
      body: {
        projectId: 7,
        tasks: {
          task_id: 'task-dates',
          startDate: null,
          dueDate: null,
        },
      },
    });
    expect(cleared.sanitizedData.tasks).toEqual({
      task_id: 'task-dates',
      startDate: null,
      dueDate: null,
    });
  });

  test('rejects invalid startDate, invalid dueDate, or startDate after dueDate', () => {
    const invalidPayloads = [
      { projectId: 7, tasks: { task_id: 't1', startDate: 'not-a-date' } },
      { projectId: 7, tasks: { task_id: 't1', dueDate: 12345 } },
      { projectId: 7, tasks: { task_id: 't1', startDate: '2025-02-15', dueDate: '2025-02-10' } },
    ];

    for (const body of invalidPayloads) {
      expect(() => validateUpdateTask({ body })).toThrow(AppError);
    }
  });
});
