const ProjectMember = require("../models/projectMember.model");

const findMemberships = (projectId, session) =>
  ProjectMember.find({ projectId }).session(session || null);

const findMembershipsForProjectIds = (projectIds) =>
  ProjectMember.find({ projectId: { $in: projectIds } }).lean();

const findMembership = (projectId, userId, session) =>
  ProjectMember.findOne({ projectId, userId }).session(session || null);

const createMembership = (membership, session) =>
  new ProjectMember(membership).save({ session });

const createMemberships = (memberships, session) =>
  ProjectMember.insertMany(memberships, { session });

const updateMembership = (projectId, userId, role, session) =>
  ProjectMember.findOneAndUpdate(
    { projectId, userId },
    { $set: { role } },
    { new: true, runValidators: true, session },
  );
const deleteMembership = (projectId, userId, session) =>
  ProjectMember.findOneAndDelete({ projectId, userId }, { session });

const deleteProjectMemberships = (projectId, session) =>
  ProjectMember.deleteMany({ projectId }, { session });

module.exports = {
  findMemberships,
  findMembershipsForProjectIds,
  findMembership,
  createMembership,
  createMemberships,
  updateMembership,
  deleteMembership,
  deleteProjectMemberships,
};
