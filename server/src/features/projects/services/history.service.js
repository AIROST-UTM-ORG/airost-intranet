const repository = require("../repository/project.repository");
const mongoose = require("mongoose");
const { isValidObjectId } = require("../../../shared/utils/validators");
const { TASK_EDITABLE_FIELDS } = require("../utils/taskFields");
const { storedCalendarDate } = require("../utils/calendarDate");

const DATE_FIELD_LABELS = {
  dueDate: "Due date",
  startDate: "Start date",
};

const describeChange = (field, oldValue, newValue, changeType) => {
  if (changeType === "created") return "Task created";
  if (changeType === "deleted") return "Task deleted";
  switch (field) {
    case "title":
      return `Title changed from "${oldValue}" to "${newValue}"`;
    case "description":
      return oldValue ? "Description updated" : "Description added";
    case "column":
      return `Status changed from "${oldValue}" to "${newValue}"`;
    case "assignee":
      return !oldValue
        ? `Assigned to ${newValue}`
        : !newValue
          ? `Unassigned from ${oldValue}`
          : `Reassigned from ${oldValue} to ${newValue}`;
    case "priority":
      return `Priority changed from "${oldValue}" to "${newValue}"`;
    case "dueDate":
    case "startDate": {
      const label = DATE_FIELD_LABELS[field];
      return !oldValue
        ? `${label} set to ${storedCalendarDate(newValue)}`
        : !newValue
          ? `${label} removed`
          : `${label} changed from ${storedCalendarDate(oldValue)} to ${storedCalendarDate(newValue)}`;
    }
    default:
      return `${field} updated`;
  }
};

const valuesAreEqual = (oldValue, newValue, field) => {
  if (oldValue == null && newValue == null) return true;
  if (oldValue == null || newValue == null) return false;
  if (field === "dueDate" || field === "startDate")
    return (
      storedCalendarDate(oldValue) === storedCalendarDate(newValue)
    );
  if (field === "assignee") return String(oldValue) === String(newValue);
  if (typeof oldValue === "string" && typeof newValue === "string")
    return oldValue.trim() === newValue.trim();
  return oldValue === newValue;
};

const createHistoryEntry = (
  taskId,
  projectId,
  changeType,
  field,
  oldValue,
  newValue,
  changedBy,
  session,
) =>
  repository.createHistory(
    {
      taskId,
      projectId,
      changeType,
      field,
      oldValue,
      newValue,
      changedBy,
      changeDescription: describeChange(field, oldValue, newValue, changeType),
    },
    session,
  );

const trackTaskChanges = async (
  oldTask,
  newTask,
  projectId,
  changedBy,
  session,
) => {
  const entries = [];
  for (const field of TASK_EDITABLE_FIELDS) {
    const oldValue = oldTask?.[field] ?? null;
    const newValue = newTask[field] ?? null;
    if (!valuesAreEqual(oldValue, newValue, field))
      entries.push(
        await createHistoryEntry(
          newTask.task_id,
          projectId,
          "updated",
          field,
          oldValue,
          newValue,
          changedBy,
          session,
        ),
      );
  }
  return entries;
};

const trackTaskCreation = (task, projectId, createdBy, session) =>
  createHistoryEntry(
    task.task_id,
    projectId,
    "created",
    "task_created",
    null,
    null,
    createdBy,
    session,
  );

const trackTaskDeletion = (task, projectId, deletedBy, session) =>
  createHistoryEntry(
    task.task_id,
    projectId,
    "deleted",
    "task_deleted",
    null,
    null,
    deletedBy,
    session,
  );
const decorateHistory = async (entries) => {
  const values = entries
    .flatMap((entry) => [
      entry.changedBy,
      entry.field === "assignee" ? entry.oldValue : null,
      entry.field === "assignee" ? entry.newValue : null,
    ])
    .filter((value) => value && isValidObjectId(String(value)))
    .map((value) => new mongoose.Types.ObjectId(String(value)));
  const users = values.length
    ? await repository.findUsersByIds([
      ...new Map(values.map((id) => [String(id), id])).values(),
    ])
    : [];
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const display = (value) => {
    if (!value) return "";
    const user = byId.get(String(value));
    if (user?.name) return user.name;
    return isValidObjectId(String(value))
      ? "Unknown user"
      : String(value);
  };
  return entries.map((entry) => {
    const plain = entry.toObject ? entry.toObject() : entry;
    const oldValueDisplay =
      plain.field === "assignee" ? display(plain.oldValue) : plain.oldValue;
    const newValueDisplay =
      plain.field === "assignee" ? display(plain.newValue) : plain.newValue;
    return {
      ...plain,
      changedByDisplay: display(plain.changedBy),
      oldValueDisplay,
      newValueDisplay,
      changeDescriptionDisplay: describeChange(
        plain.field,
        oldValueDisplay,
        newValueDisplay,
        plain.changeType,
      ),
    };
  });
};

const getTaskHistory = async (taskId, projectId) =>
  decorateHistory(await repository.findTaskHistory(taskId, projectId));

const getProjectHistory = async (projectId) =>
  decorateHistory(await repository.findProjectHistory(projectId));

module.exports = {
  createHistoryEntry,
  trackTaskChanges,
  trackTaskCreation,
  trackTaskDeletion,
  getTaskHistory,
  getProjectHistory,
  generateChangeDescription: describeChange,
  valuesAreEqual,
  decorateHistory,
};
