import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../../context/authContext";
import apiClient, { apiRequest } from "../../../shared/api/client";
import ProjectDetails from "../pages/ProjectDetails";

jest.mock("features/documentation", () => ({
  ProjectDocumentationLink: () => <a href="/docs">Open handbook</a>,
}));

jest.mock("../../../shared/api/client", () => {
  const client = {
    get: jest.fn(),
    put: jest.fn(),
  };
  return {
    __esModule: true,
    default: client,
    apiRequest: jest.fn(),
  };
});

const leadId = "64b000000000000000000001";
const advisorId = "64b000000000000000000002";
const memberId = "64b000000000000000000003";
const project = {
  _id: "64b000000000000000000010",
  projectId: 1,
  title: "Alpha Project",
  description: "Current description",
  leadId,
  lead: "Lead Name",
  members: [
    { userId: leadId, role: "lead", user: { name: "Lead Name" } },
    { userId: advisorId, role: "advisor", user: { name: "Advisor Name" } },
  ],
};
const users = [
  { _id: leadId, name: "Lead Name" },
  { _id: advisorId, name: "Advisor Name" },
  { _id: memberId, name: "New Member" },
];
let activeProject = project;

const renderDetails = (positions) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <AuthContext.Provider value={{ user: { positions } }}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/projects/1"]}>
          <Routes>
            <Route path="/projects/:id" element={<ProjectDetails />} />
            <Route path="/projects" element={<h1>Projects list</h1>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
};

describe("ProjectDetails setup editor", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    apiRequest.mockImplementation(async ({ method, url, data }) => {
      const response = method === "GET" ? await apiClient.get(url) : await apiClient.put(url, data);
      return { data: response.data?.data ?? response.data };
    });
    activeProject = project;
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects"
        ? [activeProject]
        : path.startsWith("/projects/tracking/")
          ? { tasks: [] }
          : users,
    }));
    apiClient.put.mockImplementation((path, payload) => {
      activeProject = { ...activeProject, ...payload };
      return Promise.resolve({ data: activeProject });
    });
  });

  test("admin can edit setup and save member roles through the setup API", async () => {
    renderDetails([" Admin "]);

    await userEvent.click(await screen.findByRole("button", { name: "Edit project" }));
    const name = screen.getByLabelText("Project Title");
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    await userEvent.clear(name);
    await userEvent.type(name, "Updated Alpha");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/projects/1/setup", {
      title: "Updated Alpha",
      description: "Current description",
      lead: leadId,
      members: [{ userId: advisorId, role: "advisor" }],
    }));
    expect(await screen.findByText("Project setup updated successfully.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Updated Alpha" })).toBeInTheDocument();
  });

  test("changing the lead retains existing member roles and removes the former lead", async () => {
    renderDetails(["admin"]);

    await userEvent.click(await screen.findByRole("button", { name: "Edit project" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Project lead" }), memberId);
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/projects/1/setup", {
      title: "Alpha Project",
      description: "Current description",
      lead: memberId,
      members: [{ userId: advisorId, role: "advisor" }],
    }));
  });

  test("restoring the original lead preserves an advisor selected as lead", async () => {
    renderDetails(["admin"]);

    await userEvent.click(await screen.findByRole("button", { name: "Edit project" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    const leadSelect = screen.getByRole("combobox", { name: "Project lead" });
    await userEvent.selectOptions(leadSelect, advisorId);
    expect(screen.queryByRole("combobox", { name: "Role for Advisor Name" })).not.toBeInTheDocument();
    await userEvent.selectOptions(leadSelect, leadId);
    expect(screen.getByRole("combobox", { name: "Role for Advisor Name" })).toHaveValue("advisor");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/projects/1/setup", {
      title: "Alpha Project",
      description: "Current description",
      lead: leadId,
      members: [{ userId: advisorId, role: "advisor" }],
    }));
  });

  test("keeps the setup editor open and shows an error when saving is rejected", async () => {
    apiClient.put.mockRejectedValueOnce(Object.assign(new Error("Project setup conflict."), {
      normalizedMessage: "Project setup conflict.",
      status: 409,
    }));
    renderDetails(["admin"]);

    await userEvent.click(await screen.findByRole("button", { name: "Edit project" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Project setup conflict.");
    expect(screen.getByRole("heading", { name: "Edit project setup" })).toBeInTheDocument();
  });

  test("does not expose the editing interface to non-admin users", async () => {
    renderDetails(["member"]);
    expect(await screen.findByRole("heading", { name: "Alpha Project" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("prevents removing members with assigned tasks in the setup modal", async () => {
    apiClient.get.mockImplementation((path) => Promise.resolve({
      data: path === "/projects"
        ? [activeProject]
        : path === "/projects/tracking/1"
          ? { tasks: [{ task_id: "task-1", assignee: advisorId }] }
          : users,
    }));
    renderDetails(["admin"]);

    await userEvent.click(await screen.findByRole("button", { name: "Edit project" }));
    await screen.findByRole("status", { name: "Assigned to 1 task" });
    expect(await screen.findByRole("button", { name: "Remove Advisor Name" })).toBeDisabled();
    expect(apiClient.put).not.toHaveBeenCalled();
  });

  test("Back to Projects returns to the projects list", async () => {
    renderDetails(["member"]);
    await userEvent.click(await screen.findByRole("button", { name: /back to projects/i }));
    expect(screen.getByRole("heading", { name: "Projects list" })).toBeInTheDocument();
  });
});
