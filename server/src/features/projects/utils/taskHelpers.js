const mongoose = require("mongoose");
const { TASK_EDITABLE_FIELDS } = require("./taskFields");
const { isValidObjectId } = require("../../../shared/utils/validators");

const { Types } = mongoose;
const userIdOf = (user) => user?._id || user?.id;

const taskOwner = (user) => String(userIdOf(user) || "");

const toStoredTask = (submittedTask, existingTask, user) => {
  const storedTask = {};
  for (const field of TASK_EDITABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(submittedTask, field)) {
      storedTask[field] =
        field === "assignee" &&
        submittedTask[field] &&
        isValidObjectId(String(submittedTask[field]))
          ? new Types.ObjectId(String(submittedTask[field]))
          : submittedTask[field];
    } else if (existingTask?.[field] !== undefined) {
      storedTask[field] = existingTask[field];
    }
  }
  storedTask.task_id = existingTask?.task_id || submittedTask.task_id;
  storedTask.createdBy = existingTask
    ? existingTask.createdBy
    : new Types.ObjectId(String(userIdOf(user)));
  if (existingTask?._id) storedTask._id = existingTask._id;
  return storedTask;
};

module.exports = { taskOwner, toStoredTask };
