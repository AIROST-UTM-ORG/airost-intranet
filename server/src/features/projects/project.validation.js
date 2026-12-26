const invalid = require("../../shared/utils/invalid");
const { TASK_EDITABLE_FIELDS } = require("./utils/taskFields");
const TASK_DATE_FIELDS = new Set(["dueDate", "startDate"]);
const TASK_INPUT_FIELDS = new Set([
  "task_id",
  ...TASK_EDITABLE_FIELDS,
  "createdBy",
  "assigneeDisplay",
  "createdByDisplay",
  "_id",
]);

const parseProjectId = (value) => {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === ""
  )
    invalid("Project ID must be a positive integer.");
  const stringValue = String(value).trim();
  if (!/^\d+$/.test(stringValue))
    invalid("Project ID must be a positive integer.");
  const projectId = Number(stringValue);
  if (!Number.isSafeInteger(projectId) || projectId <= 0)
    invalid("Project ID must be a positive integer.");
  return projectId;
};

const parseTaskId = (value) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > 200)
    invalid("Task ID must be a non-empty string of at most 200 characters.");
  return value.trim();
};

const sanitizeTask = (task) => {
  if (!task || typeof task !== "object" || Array.isArray(task))
    invalid("Each task must be an object.");
  const unsupportedFields = Object.keys(task).filter(
    (field) => !TASK_INPUT_FIELDS.has(field),
  );
  if (unsupportedFields.length) invalid("Task contains unsupported fields.");
  if (
    typeof task.task_id !== "string" ||
    !task.task_id.trim() ||
    task.task_id.trim().length > 200
  )
    invalid(
      "Each task must have a non-empty task_id of at most 200 characters.",
    );

  const sanitizedTask = { task_id: task.task_id.trim() };
  for (const field of TASK_EDITABLE_FIELDS) {
    if (task[field] === undefined) continue;
    if (TASK_DATE_FIELDS.has(field)) {
      if (
        task[field] !== null &&
        (typeof task[field] !== "string" ||
          Number.isNaN(Date.parse(task[field])))
      )
        invalid(`Task ${field} must be a valid date or null.`);
      sanitizedTask[field] = task[field];
    } else {
      if (task[field] !== null && typeof task[field] !== "string")
        invalid(`Task ${field} must be a string or null.`);
      if (
        field === "assignee" &&
        (task[field] === null ||
          task[field] === "" ||
          task[field] === "no_assignee")
      ) {
        sanitizedTask[field] = null;
      } else if (field === "assignee" && /^[a-f\d]{24}$/i.test(task[field])) {
        sanitizedTask[field] = task[field].toLowerCase();
      } else {
        sanitizedTask[field] = task[field];
      }
    }
  }
  if (
    sanitizedTask.startDate != null &&
    sanitizedTask.dueDate != null &&
    Date.parse(sanitizedTask.startDate) > Date.parse(sanitizedTask.dueDate)
  ) {
    invalid("Task startDate cannot be after dueDate.");
  }
  return sanitizedTask;
};

const validateTaskList = (tasks) => {
  if (!Array.isArray(tasks)) invalid("tasks must be an array.");
  const sanitizedTasks = tasks.map(sanitizeTask);
  const taskIds = sanitizedTasks.map((task) => task.task_id);
  if (new Set(taskIds).size !== taskIds.length)
    invalid("Task IDs must be unique.");
  return sanitizedTasks;
};

const validateCreateProject = (req) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body))
    invalid("Request body must be an object.");
  if (typeof body.title !== "string" || !body.title.trim())
    invalid("Project title is required.");
  const { title, description, lead, members } = body;
  if (
    lead !== undefined &&
    lead !== null &&
    lead !== "" &&
    (typeof lead !== "string" || !/^[a-f\d]{24}$/i.test(lead))
  )
    invalid("Project lead must be a valid user ID.");
  const normalizedMembers = validateProjectMembers(members);
  if (
    !(lead !== undefined && lead !== null && lead !== "") &&
    !normalizedMembers.some(({ role }) => role === "lead")
  )
    invalid("A project lead is required.");
  return {
    sanitizedData: {
      title: title.trim(),
      ...(description !== undefined ? { description } : {}),
      ...(lead !== undefined ? { lead: lead ? lead.toLowerCase() : null } : {}),
      ...(members !== undefined ? { members: normalizedMembers } : {}),
    },
  };
};

const validateProjectMembers = (members) => {
  if (members === undefined) return [];
  if (!Array.isArray(members)) invalid("members must be an array.");
  return members.map((member) => {
    if (!member || typeof member !== "object" || Array.isArray(member))
      invalid("Each project member must be an object.");
    if (
      Object.keys(member).some((field) => !["userId", "role"].includes(field))
    )
      invalid("Project member contains unsupported fields.");
    if (
      typeof member.userId !== "string" ||
      !/^[a-f\d]{24}$/i.test(member.userId)
    )
      invalid("Each project member must reference a valid user ID.");
    if (!["lead", "advisor", "member"].includes(member.role))
      invalid("Project member role must be lead, advisor, or member.");
    return { userId: member.userId.toLowerCase(), role: member.role };
  });
};

const parseProjectVersion = (value) => {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0
  )
    invalid("Project version must be a non-negative integer.");
  return value;
};

const validateUpdateProjectSetup = (req) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body))
    invalid("Request body must be an object.");
  const allowed = new Set(["title", "description", "lead", "members", "version"]);
  if (Object.keys(body).some((field) => !allowed.has(field)))
    invalid("Project setup contains unsupported fields.");
  const version = parseProjectVersion(body.version);
  if (
    body.title === undefined &&
    body.description === undefined &&
    body.lead === undefined &&
    body.members === undefined
  )
    invalid("Provide at least one project setup field to update.");
  if (
    body.title !== undefined &&
    (typeof body.title !== "string" || !body.title.trim())
  )
    invalid("Project title is required.");
  if (body.description !== undefined && typeof body.description !== "string")
    invalid("Project description must be a string.");
  if (
    body.lead !== undefined &&
    body.lead !== null &&
    body.lead !== "" &&
    (typeof body.lead !== "string" || !/^[a-f\d]{24}$/i.test(body.lead))
  )
    invalid("Project lead must be a valid user ID.");
  return {
    sanitizedData: {
      projectId: parseProjectId(req.params.projectId),
      version,
      ...(body.title !== undefined ? { title: body.title.trim() } : {}),
      ...(body.description !== undefined
        ? { description: body.description }
        : {}),
      ...(body.lead !== undefined
        ? { lead: body.lead ? body.lead.toLowerCase() : null }
        : {}),
      ...(body.members !== undefined
        ? { members: validateProjectMembers(body.members) }
        : {}),
    },
  };
};

const validateCreateOrUpdateProjectBoard = (req) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body))
    invalid("Request body must be an object.");
  const hasParamProjectId = req.params?.projectId !== undefined;
  const projectId = hasParamProjectId
    ? parseProjectId(req.params.projectId)
    : parseProjectId(body.projectId);
  if (hasParamProjectId && body.projectId !== undefined) {
    if (parseProjectId(body.projectId) !== projectId)
      invalid("Project ID in request body must match route parameter.");
  }
  return {
    sanitizedData: {
      projectId,
      tasks: validateTaskList(body.tasks),
    },
  };
};

const validateProjectIdParam = (parameterName = "projectId") => (req) => ({
  sanitizedData: { projectId: parseProjectId(req.params[parameterName]) },
});

const validateUpdateTask = (req) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body))
    invalid("Request body must be an object.");
  const hasRouteParams =
    req.params?.projectId !== undefined && req.params?.taskId !== undefined;
  if (hasRouteParams) {
    const projectId = parseProjectId(req.params.projectId);
    const taskId = parseTaskId(req.params.taskId);
    if (
      body.projectId !== undefined &&
      parseProjectId(body.projectId) !== projectId
    )
      invalid("Project ID in request body must match route parameter.");
    let rawTask;
    if (body.tasks !== undefined) {
      if (
        !body.tasks ||
        typeof body.tasks !== "object" ||
        Array.isArray(body.tasks)
      )
        invalid("tasks must be an object.");
      const unsupportedEnvelopeFields = Object.keys(body).filter(
        (field) => !["tasks", "projectId", "changedBy"].includes(field),
      );
      if (unsupportedEnvelopeFields.length)
        invalid("Request body contains unsupported fields.");
      if (
        body.tasks.task_id !== undefined &&
        parseTaskId(body.tasks.task_id) !== taskId
      )
        invalid("Task ID in request body must match route parameter.");
      rawTask = { ...body.tasks, task_id: taskId };
    } else {
      const {
        projectId: _ignoredProjectId,
        changedBy: _ignoredChangedBy,
        ...taskFields
      } = body;
      if (
        taskFields.task_id !== undefined &&
        parseTaskId(taskFields.task_id) !== taskId
      )
        invalid("Task ID in request body must match route parameter.");
      rawTask = { ...taskFields, task_id: taskId };
    }
    return {
      sanitizedData: {
        projectId,
        tasks: sanitizeTask(rawTask),
      },
    };
  }
  if (
    !body.tasks ||
    typeof body.tasks !== "object" ||
    Array.isArray(body.tasks)
  )
    invalid("tasks must be an object.");
  const tasks = sanitizeTask(body.tasks);
  return {
    sanitizedData: {
      projectId: parseProjectId(body.projectId),
      tasks,
    },
  };
};

const validateTaskHistoryParams = (req) => {
  const taskId = parseTaskId(req.params?.taskId);
  if (req.params?.projectId !== undefined) {
    return {
      sanitizedData: {
        projectId: parseProjectId(req.params.projectId),
        taskId,
      },
    };
  }
  return { sanitizedData: { taskId } };
};

module.exports = {
  validateCreateProject,
  validateUpdateProjectSetup,
  validateCreateOrUpdateProjectBoard,
  validateProjectIdParam,
  validateUpdateTask,
  validateTaskHistoryParams,
};
