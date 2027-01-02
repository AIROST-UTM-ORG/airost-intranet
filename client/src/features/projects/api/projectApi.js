import { apiRequest } from "../../../shared/api/client";

const normalizeProjectPayload = ({ title, description, lead, members }) => ({
  title,
  description: description || "",
  lead,
  members: members.filter((member) => member.userId !== lead),
});

export const createProject = (project) =>
  apiRequest({
    method: "POST",
    url: "/projects",
    data: normalizeProjectPayload(project),
  });

export const updateProjectSetup = (projectId, project) =>
  apiRequest({
    method: "PUT",
    url: `/projects/${projectId}/setup`,
    data: {
      ...normalizeProjectPayload(project),
      version: project.version,
    },
  });

export const isProjectSetupConflictError = (error) => {
  if (!error) return false;
  const code = error.code ?? error.response?.data?.error?.code;
  if (code === "PROJECT_SETUP_CONFLICT") return true;
  const status = error.status ?? error.response?.status;
  return status === 409 && code !== "MEMBER_HAS_ASSIGNED_TASKS";
};

export const deleteProject = (projectId) =>
  apiRequest({ method: "DELETE", url: `/projects/${projectId}` });

export const getProjectTracking = async (projectId, signal) => {
  const response = await apiRequest({
    method: "GET",
    url: `/projects/tracking/${projectId}`,
    signal,
  });
  return response.data;
};
