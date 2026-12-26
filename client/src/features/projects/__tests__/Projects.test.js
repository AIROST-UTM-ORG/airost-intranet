import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../../context/authContext";
import apiClient, { apiRequest } from "../../../shared/api/client";
import Projects from "../pages/Projects";

jest.mock("../../../shared/api/client", () => {
  const client = {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
  };
  return {
    __esModule: true,
    default: client,
    apiRequest: jest.fn(),
  };
});

const leadId = "64b000000000000000000001";
const memberId = "64b000000000000000000002";

const renderProjects = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <AuthContext.Provider value={{ user: { positions: ["admin"] } }}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter><Projects /></MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
};

describe("Projects create modal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    apiRequest.mockImplementation(({ method, url, data }) => {
      const request = method === "GET" ? apiClient.get(url)
        : method === "POST" ? apiClient.post(url, data)
          : method === "PUT" ? apiClient.put(url, data)
            : apiClient.delete(url);
      return request.then((response) => ({ data: response.data?.data ?? response.data })).catch((error) => {
        error.status = error.status ?? error.response?.status;
        error.code = error.code ?? error.response?.data?.error?.code;
        error.normalizedMessage = error.response?.data?.error?.message || error.normalizedMessage || error.message;
        throw error;
      });
    });
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects" ? [] : [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ],
    }));
    apiClient.post.mockResolvedValue({ data: {} });
    apiClient.put.mockResolvedValue({ data: {} });
  });

  test("creates a project with the selected member and role", async () => {
    renderProjects();
    await userEvent.click(await screen.findByRole("button", { name: "Add New Project" }));
    await userEvent.type(screen.getByPlaceholderText("Airost Intranet"), "New project");
    await userEvent.type(screen.getByPlaceholderText("Describe your project"), "A shared project workspace.");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Project lead" }), leadId);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Choose a project member" }), memberId);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "New member role" }), "advisor");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(apiClient.post).toHaveBeenCalledWith("/projects", {
      title: "New project",
      description: "A shared project workspace.",
      lead: leadId,
      members: [{ userId: memberId, role: "advisor" }],
    }));
    expect(await screen.findByText("Project created successfully.")).toBeInTheDocument();
  });

  test("confirms before discarding unsaved project creation changes", async () => {
    renderProjects();
    await userEvent.click(await screen.findByRole("button", { name: "Add New Project" }));
    await userEvent.type(screen.getByPlaceholderText("Airost Intranet"), "Draft project");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(await screen.findByRole("heading", { name: "Discard unsaved changes?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.getByDisplayValue("Draft project")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("heading", { name: "Add New Project" })).not.toBeInTheDocument();
  });

  test("opens the edit setup modal on the Projects page and saves project changes", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      description: "Existing description",
      leadId,
      version: 2,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "advisor" },
      ],
    };
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects" ? [project] : [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ],
    }));
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    expect(screen.getByRole("heading", { name: "Edit project setup" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Projects" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Existing project")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Role for Project Member" })).toHaveValue("advisor");

    const projectName = screen.getByDisplayValue("Existing project");
    await userEvent.clear(projectName);
    await userEvent.type(projectName, " Updated project ");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/projects/7/setup", {
      title: "Updated project",
      description: "Existing description",
      lead: leadId,
      members: [{ userId: memberId, role: "advisor" }],
      version: 2,
    }));
    expect(await screen.findByText("Project setup updated successfully.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Projects" })).toBeInTheDocument();
  });

  test("confirms before discarding member changes in project editing", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      description: "Existing description",
      leadId,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "member" },
      ],
    };
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects" ? [project] : [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ],
    }));
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Role for Project Member" }), "advisor");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));

    expect(await screen.findByRole("heading", { name: "Discard unsaved changes?" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.queryByRole("heading", { name: "Edit project setup" })).not.toBeInTheDocument();
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  test("shows the task count for selected members assigned to project tasks", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      leadId,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "member" },
      ],
    };
    apiClient.get.mockImplementation((path) => {
      if (path === "/projects") return Promise.resolve({ data: [project] });
      if (path === "/projects/tracking/7") {
        return Promise.resolve({
          data: {
            tasks: [
              { task_id: "task-1", assignee: memberId },
              { task_id: "task-2", assignee: memberId },
              { task_id: "task-3", assignee: leadId },
              { task_id: "task-4", assignee: null },
            ],
          },
        });
      }
      return Promise.resolve({ data: [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ] });
    });
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));

    expect(await screen.findByRole("status", { name: "Assigned to 2 tasks" })).toHaveTextContent("2 tasks");
    expect(screen.getByRole("combobox", { name: "Role for Project Member" })).toHaveValue("member");
  });

  test("shows the outgoing lead task warning and lets the admin keep them as a member", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      leadId,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "advisor" },
      ],
    };
    apiClient.get.mockImplementation((path) => {
      if (path === "/projects") return Promise.resolve({ data: [project] });
      if (path === "/projects/tracking/7") {
        return Promise.resolve({
          data: {
            tasks: Array.from({ length: 5 }, (_, index) => ({ task_id: `lead-task-${index}`, assignee: leadId })),
          },
        });
      }
      return Promise.resolve({ data: [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ] });
    });
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    expect(screen.queryByRole("button", { name: /selected lead has .* tasks?/i })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Project lead" }), memberId);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Project Lead has 5 assigned tasks. Keep them as a project member or reassign their tasks before removing them.",
    );
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Choose a project member" }), leadId);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByRole("combobox", { name: "Role for Project Lead" })).toHaveValue("member");
    expect(screen.getByRole("button", { name: "Remove Project Lead" })).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/projects/7/setup", {
      title: "Existing project",
      description: "",
      lead: memberId,
      members: [{ userId: leadId, role: "member" }],
      version: 0,
    }));
  });

  test("does not show an outgoing lead warning when they have no assigned tasks", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      leadId,
      members: [{ userId: leadId, role: "lead" }],
    };
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects" ? [project]
        : path === "/projects/tracking/7" ? { tasks: [] }
          : [
            { _id: leadId, name: "Project Lead" },
            { _id: memberId, name: "Project Member" },
          ],
    }));
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(screen.queryByRole("button", { name: /selected lead has .* tasks?/i })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Project lead" }), memberId);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("disables saving while task assignments are unavailable", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      leadId,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "member" },
      ],
    };
    apiClient.get.mockImplementation((path) => {
      if (path === "/projects") return Promise.resolve({ data: [project] });
      if (path === "/projects/tracking/7") return Promise.reject(new Error("Task service unavailable"));
      return Promise.resolve({ data: [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ] });
    });
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await screen.findByRole("alert");
    await userEvent.click(screen.getByRole("button", { name: "Remove Project Member" }));

    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  test("prevents removing members with assigned tasks", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      leadId,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "member" },
      ],
    };
    apiClient.get.mockImplementation((path) => {
      if (path === "/projects") return Promise.resolve({ data: [project] });
      if (path === "/projects/tracking/7") {
        return Promise.resolve({ data: { tasks: [{ task_id: "task-1", assignee: memberId }] } });
      }
      return Promise.resolve({ data: [
        { _id: leadId, name: "Project Lead" },
        { _id: memberId, name: "Project Member" },
      ] });
    });
    renderProjects();

    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await screen.findByRole("status", { name: "Assigned to 1 task" });
    expect(await screen.findByRole("button", { name: "Remove Project Member" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove Project Member" })).toHaveAttribute(
      "title",
      "Reassign or unassign this member's 1 task first",
    );
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  test("shows an error message when project creation fails", async () => {
    apiClient.post.mockRejectedValueOnce({ response: { data: { error: { message: "Project title is already in use." } } } });
    renderProjects();
    await userEvent.click(await screen.findByRole("button", { name: "Add New Project" }));
    await userEvent.type(screen.getByPlaceholderText("Airost Intranet"), "Duplicate project");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Project lead" }), leadId);
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(await screen.findByText("Project title is already in use.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Add New Project" })).toBeInTheDocument();
  });

  test("displays title and lead validation errors", async () => {
    renderProjects();
    await userEvent.click(await screen.findByRole("button", { name: "Add New Project" }));
    await act(async () => userEvent.click(screen.getByRole("button", { name: "Submit" })));

    expect(await screen.findByText("Project title is required.")).toBeInTheDocument();
    expect(await screen.findByText("Select a project lead.")).toBeInTheDocument();
    await act(async () => userEvent.click(screen.getByRole("button", { name: "Close" })));
  });

  test("blocks resubmission on 409 setup conflict until the latest project is reloaded", async () => {
    let currentProject = {
      projectId: 7,
      title: "Existing project",
      description: "Original description",
      leadId,
      version: 0,
      members: [{ userId: leadId, role: "lead" }],
    };
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects"
        ? [currentProject]
        : path === "/projects/tracking/7"
          ? { tasks: [] }
          : [
            { _id: leadId, name: "Project Lead" },
            { _id: memberId, name: "Project Member" },
          ],
    }));
    apiClient.put.mockRejectedValueOnce({
      response: {
        status: 409,
        data: {
          error: {
            code: "PROJECT_SETUP_CONFLICT",
            message: "This project was modified by another administrator. Reload the latest project details before saving again.",
          },
        },
      },
    });

    renderProjects();
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());

    const titleInput = screen.getByDisplayValue("Existing project");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Stale rename");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This project was modified by another administrator. Reload the latest project details before saving again.",
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();

    // Simulate another admin having added Project Member and bumped version to 1.
    currentProject = {
      projectId: 7,
      title: "Renamed by other admin",
      description: "Fresh description",
      leadId,
      version: 1,
      members: [
        { userId: leadId, role: "lead" },
        { userId: memberId, role: "advisor" },
      ],
    };
    apiClient.put.mockResolvedValueOnce({ data: { ...currentProject, version: 2 } });

    await userEvent.click(screen.getByRole("button", { name: "Reload latest project" }));

    await waitFor(() => expect(screen.getByDisplayValue("Renamed by other admin")).toBeInTheDocument());
    expect(screen.getByRole("combobox", { name: "Role for Project Member" })).toHaveValue("advisor");
    expect(screen.queryByRole("button", { name: "Reload latest project" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());

    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(apiClient.put).toHaveBeenLastCalledWith("/projects/7/setup", {
      title: "Renamed by other admin",
      description: "Fresh description",
      lead: leadId,
      members: [{ userId: memberId, role: "advisor" }],
      version: 1,
    }));
  });

});
