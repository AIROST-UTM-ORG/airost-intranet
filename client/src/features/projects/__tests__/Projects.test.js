import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../../context/authContext";
import apiClient from "../../../shared/api/client";
import Projects from "../pages/Projects";

jest.mock("../../../shared/api/client", () => ({
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
}));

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

  test("opens the edit setup modal on the Projects page and saves project changes", async () => {
    const project = {
      projectId: 7,
      title: "Existing project",
      description: "Existing description",
      leadId,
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
    expect(screen.getByRole("heading", { name: "Edit project setup" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Projects" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("Existing project")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Role for Project Member" })).toHaveValue("advisor");

    const projectName = screen.getByDisplayValue("Existing project");
    await userEvent.clear(projectName);
    await userEvent.type(projectName, "Updated project");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(apiClient.put).toHaveBeenCalledWith("/projects/7/setup", {
      title: "Updated project",
      description: "Existing description",
      lead: leadId,
      members: [{ userId: memberId, role: "advisor" }],
    }));
    expect(await screen.findByText("Project setup updated successfully.")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Projects" })).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));

    expect(await screen.findByText("Project title is required.")).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("Airost Intranet"), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByText("Project title cannot be blank.")).toBeInTheDocument();

    await userEvent.clear(screen.getByPlaceholderText("Airost Intranet"));
    await userEvent.type(screen.getByPlaceholderText("Airost Intranet"), "Valid project");
    await userEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByText("Select a project lead.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
  });

});
