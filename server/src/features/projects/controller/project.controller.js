const asyncHandler = require("../../../shared/utils/asyncHandler");
const { sendSuccess } = require("../../../shared/utils/apiResponse");
const projectService = require("../services/project.service");

const isLegacyProjectRequest = (req) => req.baseUrl === "/projects";

const getProjects = asyncHandler(async (req, res) => {
  const projects = await projectService.getProjects();
  if (isLegacyProjectRequest(req)) return res.status(200).json(projects);
  return sendSuccess(res, projects);
});

const getProjectById = asyncHandler(async (req, res) => {
  const project = await projectService.getProjectById(req.sanitizedData.projectId);
  if (isLegacyProjectRequest(req)) return res.status(200).json(project);
  return sendSuccess(res, project);
});

const createProject = asyncHandler(async (req, res) => {
  const project = await projectService.createProject(req.sanitizedData);
  if (isLegacyProjectRequest(req)) return res.status(201).json(project);
  return sendSuccess(res, project, 201);
});

const deleteProject = asyncHandler(async (req, res) => {
  const result = await projectService.deleteProject(req.sanitizedData.projectId);
  if (isLegacyProjectRequest(req)) return res.status(200).json(result);
  return sendSuccess(res, result);
});

const updateProjectSetup = asyncHandler(async (req, res) => {
  const project = await projectService.updateProjectSetup(req.sanitizedData.projectId, req.sanitizedData);
  if (isLegacyProjectRequest(req)) return res.status(200).json(project);
  return sendSuccess(res, project);
});

const getMyProjects = asyncHandler(async (req, res) => {
  const projects = await projectService.getProjectsForUser(req.user._id || req.user.id);
  if (isLegacyProjectRequest(req)) return res.status(200).json(projects);
  return sendSuccess(res, projects);
});

module.exports = { getProjects, getProjectById, createProject, updateProjectSetup, getMyProjects, deleteProject };
