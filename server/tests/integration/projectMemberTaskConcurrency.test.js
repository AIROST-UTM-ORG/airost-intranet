const { connect, clearDatabase, closeDatabase } = require('../setup/mongoSetup');
const Project = require('../../src/features/projects/models/project.model');
const ProjectBoard = require('../../src/features/projects/models/projectBoard.model');
const ProjectMember = require('../../src/features/projects/models/projectMember.model');
const User = require('../../src/features/members/models/member.model');
const projectRepository = require('../../src/features/projects/repository/project.repository');
const projectMemberService = require('../../src/features/projects/services/projectMember.service');
const taskService = require('../../src/features/projects/services/task.service');

beforeAll(connect);
afterEach(async () => {
  jest.restoreAllMocks();
  await clearDatabase();
});
afterAll(closeDatabase);

test('concurrent member removal and task assignment cannot leave an assigned non-member', async () => {
  const admin = await User.create({
    name: 'Project Admin',
    email: 'admin@example.com',
    positions: ['admin'],
  });
  const assignee = await User.create({
    name: 'Project Member',
    email: 'member@example.com',
    positions: ['member'],
  });
  const lead = await User.create({
    name: 'Project Lead',
    email: 'lead@example.com',
    positions: ['member'],
  });
  const project = await Project.create({ projectId: 41, title: 'Concurrency' });
  await ProjectMember.create([
    { projectId: project._id, userId: lead._id, role: 'lead' },
    { projectId: project._id, userId: assignee._id, role: 'member' },
  ]);
  await ProjectBoard.create({
    projectId: 41,
    tasks: [{
      task_id: 'task-1',
      title: 'Unassigned task',
      assignee: null,
      createdBy: admin._id,
    }],
  });

  // Hold both transactions after their reads, then let MongoDB arbitrate the
  // shared project-document write under real replica-set transaction rules.
  const bump = projectRepository.bumpProjectVersion;
  let arrivals = 0;
  let release;
  const bothArrived = new Promise((resolve) => { release = resolve; });
  jest.spyOn(projectRepository, 'bumpProjectVersion').mockImplementation(async (...args) => {
    arrivals += 1;
    if (arrivals === 2) release();
    if (arrivals <= 2) await bothArrived;
    return bump(...args);
  });

  const outcomes = await Promise.allSettled([
    projectMemberService.removeProjectMember(41, String(assignee._id)),
    taskService.updateTask({
      projectId: 41,
      tasks: { task_id: 'task-1', assignee: String(assignee._id) },
    }, admin),
  ]);

  expect(outcomes.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
  expect(outcomes.filter(({ status }) => status === 'rejected')).toHaveLength(1);

  const membership = await ProjectMember.findOne({ projectId: project._id, userId: assignee._id });
  const board = await ProjectBoard.findOne({ projectId: 41 });
  const assignedUserId = board.tasks[0].assignee == null
    ? null
    : String(board.tasks[0].assignee);

  if (membership) {
    expect(assignedUserId).toBe(String(assignee._id));
  } else {
    expect(assignedUserId).toBeNull();
  }
  expect(Boolean(membership)).toBe(assignedUserId !== null);
});
