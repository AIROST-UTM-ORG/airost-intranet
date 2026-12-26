const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  title: String,
  column: String,
  // Mixed keeps pre-migration string values readable; task services persist ObjectIds for new writes.
  assignee: mongoose.Schema.Types.Mixed,
  createdBy: mongoose.Schema.Types.Mixed,
  description: String,
  priority: String,
  dueDate: Date,
  startDate: Date,
  task_id: String,
});

const projectBoardSchema = new mongoose.Schema({
  projectId: {
    type: Number,
    required: true,
    unique: true,
  },
  tasks: [taskSchema],
});

module.exports = mongoose.models.ProjectBoard || mongoose.model('ProjectBoard', projectBoardSchema);
