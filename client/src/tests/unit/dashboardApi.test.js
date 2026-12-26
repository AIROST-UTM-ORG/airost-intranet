import apiClient from "../../shared/api/client";
import { getDashboardProjects } from "../../features/dashboard/api/dashboardApi";

describe("dashboardApi", () => {
  const originalAdapter = apiClient.defaults.adapter;

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
  });

  test("loads projects from the project endpoint and adapts its fields for the dashboard", async () => {
    let capturedConfig;
    apiClient.defaults.adapter = jest.fn(async (config) => {
      capturedConfig = config;
      return {
        data: {
          success: true,
          data: [
            {
              projectId: 6,
              title: "Older project",
              membershipRole: "member",
              updatedAt: "2025-01-02T00:00:00.000Z",
              taskCounts: {
                backlog: 0,
                todo: 0,
                inProgress: 0,
                done: 0,
                total: 0,
              },
            },
            {
              projectId: 7,
              title: "Dashboard project",
              description: "Project description",
              membershipRole: "advisor",
              updatedAt: "2026-01-02T00:00:00.000Z",
              taskCounts: {
                backlog: 1,
                todo: 2,
                inProgress: 3,
                done: 4,
                total: 10,
              },
            },
          ],
        },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    });

    const projects = await getDashboardProjects();

    expect(capturedConfig.url).toBe("/projects/mine");
    expect(projects[0]).toEqual({
      projectId: 7,
      title: "Dashboard project",
      description: "Project description",
      role: "advisor",
      taskCounts: { backlog: 1, todo: 2, doing: 3, done: 4 },
    });
    expect(projects.map(({ projectId }) => projectId)).toEqual([7, 6]);
  });

  test("rejects malformed project data", async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      data: { success: true, data: [{ projectId: 7 }] },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    }));

    await expect(getDashboardProjects()).rejects.toThrow(
      "My projects response is invalid.",
    );
  });

  test("sorts projects with missing titles using the display fallback", async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      data: {
        success: true,
        data: [
          {
            projectId: 2,
            membershipRole: "member",
            updatedAt: "2026-01-01T00:00:00.000Z",
            taskCounts: { backlog: 0, todo: 0, inProgress: 0, done: 0, total: 0 },
          },
          {
            projectId: 1,
            title: "Bridge Design",
            membershipRole: "member",
            updatedAt: "2026-01-01T00:00:00.000Z",
            taskCounts: { backlog: 0, todo: 0, inProgress: 0, done: 0, total: 0 },
          },
        ],
      },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    }));

    const projects = await getDashboardProjects();

    expect(projects.map(({ title }) => title)).toEqual(["Bridge Design", "Untitled project"]);
  });

  test("rejects a legacy raw array response shape", async () => {
    apiClient.defaults.adapter = jest.fn(async (config) => ({
      data: [{
        projectId: 8,
        membershipRole: "member",
        taskCounts: { backlog: 0, todo: 0, inProgress: 1, done: 0, total: 1 },
      }],
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    }));

    await expect(getDashboardProjects()).rejects.toThrow(/Malformed API response/);
  });

  test("propagates API errors", async () => {
    apiClient.defaults.adapter = jest.fn(async () => {
      throw new Error("Project request failed");
    });

    await expect(getDashboardProjects()).rejects.toThrow("Project request failed");
  });
});
