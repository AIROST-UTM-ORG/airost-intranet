import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/authContext";
import Dashboard from "../../features/dashboard/pages/Dashboard";
import { getDashboardProjects } from "../../features/dashboard/api/dashboardApi";
import { listSpaces } from "../../features/documentation/spaces/api/spaceApi";

jest.mock("../../features/dashboard/api/dashboardApi", () => ({
  getDashboardProjects: jest.fn(),
}));

jest.mock("../../features/documentation/spaces/api/spaceApi", () => ({
  listSpaces: jest.fn(),
}));

const project = {
  projectId: 4,
  title: "Bridge Design",
  description: "Designing the bridge",
  role: "member",
  taskCounts: { backlog: 1, todo: 2, doing: 3, done: 4 },
};

const renderDashboard = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <AuthContext.Provider value={{
      user: {
        name: "Lee",
        positions: ["member"],
        year: "Year 3",
        course: "Aerospace Engineering",
        description: "Designing aircraft and supporting the team.",
      },
    }}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/profile/edit" element={<div>Profile editor</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
};

describe("Dashboard", () => {
  beforeEach(() => {
    getDashboardProjects.mockResolvedValue([]);
    listSpaces.mockResolvedValue([]);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  test("renders loading state while project data is pending", () => {
    getDashboardProjects.mockReturnValue(new Promise(() => {}));
    renderDashboard();

    expect(screen.getByText("Loading your project activity…")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(3);
  });

  test("renders an error and retries project loading", async () => {
    getDashboardProjects
      .mockRejectedValueOnce(new Error("Request failed"))
      .mockResolvedValueOnce([project]);
    renderDashboard();

    const retryButton = await screen.findAllByRole("button", { name: "Try again" });
    expect(screen.getByText("Project memberships unavailable")).toBeInTheDocument();
    expect(screen.queryByText(/0 projects/)).not.toBeInTheDocument();
    fireEvent.click(retryButton[0]);

    expect(await screen.findByText("Bridge Design")).toBeInTheDocument();
  });

  test("renders empty project and task states", async () => {
    renderDashboard();

    const editProfileButton = screen.getByRole("button", { name: "Edit profile" });
    expect(editProfileButton).toHaveAttribute("title", "Edit profile");
    expect(await screen.findByText("You’re not listed on a project yet.")).toBeInTheDocument();
    expect(screen.getByText("No project task activity to chart yet.")).toBeInTheDocument();
  });

  test("renders profile details and description in the hero", () => {
    renderDashboard();

    expect(screen.getByText("Year 3")).toBeInTheDocument();
    expect(screen.getByText("Aerospace Engineering")).toBeInTheDocument();
    expect(screen.getByText("Designing aircraft and supporting the team.")).toBeInTheDocument();
  });

  test("navigates to profile editing from the inline edit button", () => {
    renderDashboard();

    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));

    expect(screen.getByText("Profile editor")).toBeInTheDocument();
  });

  test("renders populated project and task data", async () => {
    getDashboardProjects.mockResolvedValue([project]);
    renderDashboard();

    expect(await screen.findByText("Bridge Design")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("10")).toBeInTheDocument());
    expect(screen.getByText("4 of 10 tasks complete")).toBeInTheDocument();
  });
});
