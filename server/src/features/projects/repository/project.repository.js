const Project = require("../models/project.model");
const ProjectBoard = require("../models/projectBoard.model");
const TaskHistory = require("../models/taskHistory.model");
const ProjectCounter = require("../models/projectCounter.model");
const ProjectMember = require("../models/projectMember.model");
const members = require("../../members");

const findAllProjects = () => Project.find();

const findUsersByIds = (ids, session) => members.findUsersByIds(ids, session);

const findUsersForLegacyIdentity = (value, session) =>
  members.findUsersForLegacyIdentity(value, session);

const ensureProjectIndexes = () =>
  Promise.all([Project.init(), ProjectBoard.init()]);
const ensureMembershipIndexes = () => ProjectMember.init();

const findProjectById = (id) => Project.findById(id);

const findProjectsMatchingLead = (regex) =>
  Project.find({ lead: { $regex: regex } })
    .select("_id")
    .lean();

const findProjectsForLeadConditions = (conditions) =>
  Project.find({ $or: conditions }).select("_id lead").lean();
const findProjectsMatchingSearch = (regex) =>
  Project.find({
    $or: [{ title: { $regex: regex } }, { name: { $regex: regex } }],
  }).select("_id");

const findHighestProjectId = (session) =>
  Project.findOne({}, { projectId: 1 })
    .sort({ projectId: -1 })
    .session(session || null)
    .lean();

const findProjectByProjectId = (projectId, session) =>
  Project.findOne({ projectId }).session(session || null);
const findProjectsForUser = async (userId) => {
  const memberships = await ProjectMember.find({ userId })
    .populate("projectId")
    .lean();
  const projects = memberships
    .filter(({ projectId }) => projectId)
    .map(({ projectId, role }) => ({ ...projectId, membershipRole: role }));
  const boards = await ProjectBoard.find({
    projectId: { $in: projects.map((project) => project.projectId) },
  })
    .select("projectId tasks")
    .lean();
  const boardByProjectId = new Map(
    boards.map((board) => [board.projectId, board]),
  );
  return projects.map((project) => {
    const tasks = boardByProjectId.get(project.projectId)?.tasks || [];
    const counts = {
      backlog: 0,
      todo: 0,
      inProgress: 0,
      done: 0,
      total: tasks.length,
    };
    for (const task of tasks) {
      const column = String(task.column || "")
        .trim()
        .toLowerCase()
        .replace(/[ _-]/g, "");
      if (column === "backlog") counts.backlog += 1;
      else if (column === "todo") counts.todo += 1;
      else if (column === "inprogress" || column === "doing")
        counts.inProgress += 1;
      else if (column === "done" || column === "completed") counts.done += 1;
    }
    return { ...project, taskCounts: counts };
  });
};

const allocateProjectId = async (session) => {
  const counterExists = await ProjectCounter.findById("projects")
    .session(session || null)
    .lean();

  if (!counterExists) {
    const latest = await findHighestProjectId(session);
    await ProjectCounter.findOneAndUpdate(
      { _id: "projects" },
      { $setOnInsert: { sequence: latest?.projectId ?? 0 } },
      { upsert: true, new: true, setDefaultsOnInsert: true, session },
    );
  }

  const counter = await ProjectCounter.findOneAndUpdate(
    { _id: "projects" },
    { $inc: { sequence: 1 } },
    { upsert: true, new: true, session },
  );
  return counter.sequence;
};

const createProject = (project, session) =>
  new Project(project).save({ session });

const updateProjectByProjectId = (projectId, fields, session) =>
  Project.findOneAndUpdate(
    { projectId },
    { $set: fields },
    { new: true, runValidators: true, session },
  );
const projectVersionFilter = (expectedVersion) =>
  expectedVersion === 0
    ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
    : { version: expectedVersion };
const updateProjectSetupWithVersion = (
  projectId,
  fields,
  expectedVersion,
  session,
) =>
  Project.findOneAndUpdate(
    { projectId, ...projectVersionFilter(expectedVersion) },
    {
      ...(Object.keys(fields).length ? { $set: fields } : {}),
      $inc: { version: 1, __v: 1 },
    },
    { new: true, runValidators: true, session },
  );
const bumpProjectVersion = (projectId, session) =>
  Project.updateOne({ projectId }, { $inc: { __v: 1 } }, { session });
const incrementProjectSetupVersion = (projectId, session) =>
  Project.updateOne({ projectId }, { $inc: { version: 1 } }, { session });
const findAssignedTask = async (
  projectId,
  userId,
  userIdentityValues,
  session,
) => {
  const board = await ProjectBoard.findOne({ projectId }).session(
    session || null,
  );
  const identities = new Set([
    String(userId).toLowerCase(),
    ...userIdentityValues.map(String).map((value) => value.toLowerCase()),
  ]);
  return board?.tasks.some(
    (task) =>
      task.assignee && identities.has(String(task.assignee).toLowerCase()),
  )
    ? board
    : null;
};
const findAllBoards = (session) => ProjectBoard.find().session(session || null);
const saveBoard = (board, session) => board.save({ session });

const deleteProjectByProjectId = (projectId, session) =>
  Project.findOneAndDelete({ projectId }, { session });

const findBoard = (filter, session) =>
  ProjectBoard.findOne(filter).session(session || null);

const createBoard = (board, session) =>
  new ProjectBoard(board).save({ session });

const deleteBoard = (projectId, session) =>
  ProjectBoard.findOneAndDelete({ projectId }, { session });

const updateBoardTasks = (projectId, tasks, expectedVersion, session) =>
  ProjectBoard.findOneAndUpdate(
    { projectId, __v: expectedVersion },
    { $set: { tasks }, $inc: { __v: 1 } },
    { new: true, session },
  );

const findTaskHistory = (taskId, projectId) =>
  TaskHistory.find(
    projectId !== undefined ? { projectId, taskId } : { taskId },
  ).sort({ timestamp: -1 });

const findProjectHistory = (projectId) =>
  TaskHistory.find({ projectId }).sort({ timestamp: -1 });

const createHistory = (entry, session) =>
  new TaskHistory(entry).save({ session });

module.exports = {
  findAllProjects,
  findUsersByIds,
  findUsersForLegacyIdentity,
  ensureMembershipIndexes,
  findProjectsForUser,
  ensureProjectIndexes,
  findProjectById,
  findProjectsMatchingLead,
  findProjectsForLeadConditions,
  findProjectsMatchingSearch,
  findHighestProjectId,
  allocateProjectId,
  createProject,
  deleteProjectByProjectId,
  findProjectByProjectId,
  updateProjectByProjectId,
  updateProjectSetupWithVersion,
  bumpProjectVersion,
  incrementProjectSetupVersion,
  findAssignedTask,
  findAllBoards,
  findBoard,
  createBoard,
  deleteBoard,
  updateBoardTasks,
  saveBoard,
  findTaskHistory,
  findProjectHistory,
  createHistory,
};
