const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  projectId: {
    type: Number,
    required: true,
    unique: true,
  },
  title: String,
  description: String,
  lead: String,
  version: {
    type: Number,
    default: 0,
  },
}, { timestamps: true });

module.exports = mongoose.models.Project || mongoose.model('Project', projectSchema);
