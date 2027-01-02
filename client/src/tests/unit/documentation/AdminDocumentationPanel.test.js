import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import apiClient, { apiRequest } from "../../../shared/api/client";
import Admin from "../../../features/admin";
import AdminDocumentationPanel from "../../../features/documentation/admin";
import { AuthContext } from "../../../context/authContext";
import * as adminApi from "../../../features/documentation/admin/api/adminApi";
import { resetMockData } from "../../../features/documentation/shared/api/mockData";

jest.mock("../../../shared/api/client", () => {
  const mockClient = {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  };
  return {
    __esModule: true,
    default: mockClient,
    apiClient: mockClient,
    apiRequest: jest.fn().mockResolvedValue({ data: [], meta: undefined }),
    resetAuthUnauthorizedLock: jest.fn(),
  };
});

const renderWithAuth = (ui, user = null) => {
  return render(
    <AuthContext.Provider value={{ user, loading: false }}>
      <MemoryRouter initialEntries={["/admin"]}>{ui}</MemoryRouter>
    </AuthContext.Provider>
  );
};

describe("Admin Console - Documentation Oversight Panel", () => {
  const adminUser = {
    _id: "admin-1",
    name: "Admin Alice",
    positions: ["admin"],
  };

  const memberUser = {
    _id: "member-1",
    name: "Member Bob",
    positions: ["member"],
  };

  beforeEach(() => {
    resetMockData();
    jest.restoreAllMocks();
    apiClient.get.mockResolvedValue({ data: [] });
    apiRequest.mockResolvedValue({ data: [], meta: undefined });
  });

  // ---------------------------------------------------------------------------
  // 1. Guard & Tabs
  // ---------------------------------------------------------------------------
  test("tab hidden for non-admins and panel refuses to render for them", async () => {
    // A. Render Admin with non-admin
    const { unmount: unmountMember } = renderWithAuth(<Admin />, memberUser);
    expect(screen.queryByTestId("admin-tab-documentation")).not.toBeInTheDocument();
    unmountMember();

    // B. Attempt to render AdminDocumentationPanel directly with non-admin
    const { unmount: unmountDirect } = renderWithAuth(<AdminDocumentationPanel />, memberUser);
    expect(screen.getByTestId("admin-doc-unauthorized")).toBeInTheDocument();
    expect(screen.queryByTestId("admin-spaces-table")).not.toBeInTheDocument();
    unmountDirect();

    // C. Render Admin with admin
    renderWithAuth(<Admin />, adminUser);
    expect(screen.getByTestId("admin-tab-documentation")).toBeInTheDocument();
    expect(screen.getByTestId("admin-tab-users")).toBeInTheDocument();

    // Click Documentation Tab
    fireEvent.click(screen.getByTestId("admin-tab-documentation"));
    expect(await screen.findByTestId("admin-documentation-panel")).toBeInTheDocument();
    expect(screen.getByTestId("admin-doc-heading")).toHaveTextContent(
      "Documentation Spaces Oversight"
    );
  });

  // ---------------------------------------------------------------------------
  // 2. Table renders rows with counts
  // ---------------------------------------------------------------------------
  test("table renders all spaces with projects, owners, metrics, and links", async () => {
    renderWithAuth(<AdminDocumentationPanel />, adminUser);

    expect(await screen.findByTestId("admin-spaces-table")).toBeInTheDocument();

    // Check Engineering Handbook row
    const row = await screen.findByTestId("admin-space-row-65f29d20c571c48201a00001");
    expect(row).toBeInTheDocument();

    // Space title link
    const titleLink = screen.getByTestId("space-title-link-65f29d20c571c48201a00001");
    expect(titleLink).toHaveAttribute("href", "/doc/spaces/65f29d20c571c48201a00001");
    expect(titleLink).toHaveTextContent("Engineering Handbook");

    // Project title
    expect(row).toHaveTextContent("Airost Intranet");

    // Metrics
    expect(screen.getByTestId("active-docs-count-65f29d20c571c48201a00001")).toHaveTextContent("8");
    expect(screen.getByTestId("archived-docs-count-65f29d20c571c48201a00001")).toHaveTextContent("2");
  });

  // ---------------------------------------------------------------------------
  // 3. Pagination
  // ---------------------------------------------------------------------------
  test("pagination: navigates previous and next pages with server-side page count", async () => {
    const listSpy = jest.spyOn(adminApi, "getAdminSpaces").mockImplementation(async ({ page }) => {
      return {
        spaces: [
          {
            _id: `space-${page}`,
            title: `Space on Page ${page}`,
            project: { _id: "p1", title: "Project 1" },
            owner: { _id: "u1", name: "User 1", email: "u1@airost.org" },
            accessType: "all",
            updateType: "all",
            documentCount: 5,
            archivedCount: 1,
            updatedAt: "2026-10-15T00:00:00.000Z",
          },
        ],
        page,
        limit: 25,
        total: 55, // 3 pages total
      };
    });

    renderWithAuth(<AdminDocumentationPanel />, adminUser);

    expect(await screen.findByTestId("pagination-info")).toHaveTextContent(
      "Showing 1 to 25 of 55 spaces"
    );
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();

    const prevBtn = screen.getByTestId("pagination-prev");
    const nextBtn = screen.getByTestId("pagination-next");

    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    // Go to next page
    fireEvent.click(nextBtn);
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
    });
    expect(await screen.findByTestId("pagination-info")).toHaveTextContent(
      "Showing 26 to 50 of 55 spaces"
    );
    expect(prevBtn).not.toBeDisabled();

    // Go to previous page
    fireEvent.click(prevBtn);
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Search
  // ---------------------------------------------------------------------------
  test("search: debounces input, queries server with q, and clear button restores list", async () => {
    const listSpy = jest.spyOn(adminApi, "getAdminSpaces");

    renderWithAuth(<AdminDocumentationPanel />, adminUser);
    expect(await screen.findByTestId("admin-spaces-table")).toBeInTheDocument();

    const searchInput = screen.getByTestId("admin-spaces-search-input");
    fireEvent.change(searchInput, { target: { value: "Engineering" } });

    await waitFor(
      () => {
        expect(listSpy).toHaveBeenCalledWith(
          expect.objectContaining({ q: "Engineering", page: 1 })
        );
      },
      { timeout: 1000 }
    );

    // Clear search
    const clearBtn = await screen.findByTestId("admin-spaces-search-clear");
    fireEvent.click(clearBtn);

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ q: "", page: 1 }));
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Reassign Space Owner
  // ---------------------------------------------------------------------------
  test("reassign owner: renders members with names and emails, confirms reassign, updates UI and toast", async () => {
    const reassignSpy = jest.spyOn(adminApi, "reassignSpaceOwner").mockResolvedValue({
      space: { _id: "65f29d20c571c48201a00001", createdBy: "65f29d20c571c48201a33331" },
    });
    const listSpy = jest.spyOn(adminApi, "getAdminSpaces");

    renderWithAuth(<AdminDocumentationPanel />, adminUser);
    expect(await screen.findByTestId("admin-space-row-65f29d20c571c48201a00001")).toBeInTheDocument();

    // Open action menu
    fireEvent.click(screen.getByTestId("space-actions-trigger-65f29d20c571c48201a00001"));
    const reassignBtn = screen.getByTestId("reassign-owner-btn-65f29d20c571c48201a00001");
    fireEvent.click(reassignBtn);

    // Modal open
    expect(await screen.findByTestId("reassign-owner-modal")).toBeInTheDocument();
    expect(screen.getByTestId("reassign-modal-title")).toHaveTextContent("Reassign Space Owner");

    // Select Jess (user ID: 65f29d20c571c48201a33331)
    const jessOption = await screen.findByTestId("member-option-65f29d20c571c48201a33331");
    fireEvent.click(jessOption);

    // Confirm button enabled
    const confirmBtn = screen.getByTestId("reassign-confirm-btn");
    expect(confirmBtn).not.toBeDisabled();
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(reassignSpy).toHaveBeenCalledWith("65f29d20c571c48201a00001", "65f29d20c571c48201a33331");
    });

    // Toast and modal closed
    expect(await screen.findByTestId("admin-doc-toast")).toHaveTextContent(
      "Space owner reassigned successfully"
    );
    expect(screen.queryByTestId("reassign-owner-modal")).not.toBeInTheDocument();
    expect(listSpy).toHaveBeenCalled();
  });

  test("reassign owner: handles 400, 404, and 500 error responses inline", async () => {
    renderWithAuth(<AdminDocumentationPanel />, adminUser);
    expect(await screen.findByTestId("admin-space-row-65f29d20c571c48201a00001")).toBeInTheDocument();

    // Open modal
    fireEvent.click(screen.getByTestId("space-actions-trigger-65f29d20c571c48201a00001"));
    fireEvent.click(screen.getByTestId("reassign-owner-btn-65f29d20c571c48201a00001"));
    expect(await screen.findByTestId("reassign-owner-modal")).toBeInTheDocument();

    const jessOption = await screen.findByTestId("member-option-65f29d20c571c48201a33331");
    fireEvent.click(jessOption);

    // 1. 400 Validation Error
    const err400 = new Error("User is inactive");
    err400.response = { data: { error: { code: "VALIDATION_ERROR", message: "Selected user is inactive" } } };
    const err400Spy = jest.spyOn(adminApi, "reassignSpaceOwner").mockRejectedValueOnce(err400);

    fireEvent.click(screen.getByTestId("reassign-confirm-btn"));
    expect(await screen.findByTestId("reassign-error-message")).toHaveTextContent(
      "Selected user is inactive"
    );
    expect(err400Spy).toHaveBeenCalled();

    // 2. 404 Not Found Error
    const err404 = new Error("Space not found");
    err404.response = { data: { error: { code: "NOT_FOUND", message: "Documentation space not found" } } };
    const err404Spy = jest.spyOn(adminApi, "reassignSpaceOwner").mockRejectedValueOnce(err404);

    fireEvent.click(screen.getByTestId("reassign-confirm-btn"));
    expect(await screen.findByTestId("reassign-error-message")).toHaveTextContent(
      "Documentation space not found"
    );
    expect(err404Spy).toHaveBeenCalled();

    // 3. 500 Internal Error
    const err500 = new Error("Server error");
    err500.response = { data: { error: { code: "INTERNAL_ERROR", message: "Internal server error" } } };
    const err500Spy = jest.spyOn(adminApi, "reassignSpaceOwner").mockRejectedValueOnce(err500);

    fireEvent.click(screen.getByTestId("reassign-confirm-btn"));
    expect(await screen.findByTestId("reassign-error-message")).toHaveTextContent(
      "Internal server error"
    );
    expect(err500Spy).toHaveBeenCalled();

    // Cancel closes modal
    fireEvent.click(screen.getByTestId("reassign-cancel-btn"));
    await waitFor(() => {
      expect(screen.queryByTestId("reassign-owner-modal")).not.toBeInTheDocument();
    });
  });

  // ---------------------------------------------------------------------------
  // 6. Delete Space with Typed Confirmation
  // ---------------------------------------------------------------------------
  test("delete space: requires exact typed title to confirm and calls deleteSpace API", async () => {
    const deleteSpy = jest.spyOn(adminApi, "deleteSpace").mockResolvedValue({
      deletedSpaceId: "65f29d20c571c48201a00001",
    });

    renderWithAuth(<AdminDocumentationPanel />, adminUser);
    expect(await screen.findByTestId("admin-space-row-65f29d20c571c48201a00001")).toBeInTheDocument();

    // Trigger delete action
    fireEvent.click(screen.getByTestId("space-actions-trigger-65f29d20c571c48201a00001"));
    fireEvent.click(screen.getByTestId("delete-space-btn-65f29d20c571c48201a00001"));

    // Modal opens
    const modal = await screen.findByTestId("admin-delete-space-modal");
    expect(modal).toBeInTheDocument();
    expect(screen.getByTestId("delete-modal-title")).toHaveTextContent("Delete Engineering Handbook?");

    const confirmBtn = screen.getByTestId("delete-modal-confirm-btn");
    expect(confirmBtn).toBeDisabled();

    // Partial text
    const input = screen.getByTestId("delete-confirm-input");
    fireEvent.change(input, { target: { value: "Engineering" } });
    expect(confirmBtn).toBeDisabled();

    // Exact title
    fireEvent.change(input, { target: { value: "Engineering Handbook" } });
    expect(confirmBtn).not.toBeDisabled();

    // Confirm delete
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith("65f29d20c571c48201a00001");
    });

    expect(await screen.findByTestId("admin-doc-toast")).toHaveTextContent(
      "permanently deleted"
    );
  });

  // ---------------------------------------------------------------------------
  // 7. Empty and Error States with Retry
  // ---------------------------------------------------------------------------
  test("empty states: renders 'No documentation spaces yet' or 'No spaces match your search'", async () => {
    // 1. No spaces total
    const emptySpy1 = jest.spyOn(adminApi, "getAdminSpaces").mockResolvedValueOnce({
      spaces: [],
      page: 1,
      limit: 25,
      total: 0,
    });

    const { unmount } = renderWithAuth(<AdminDocumentationPanel />, adminUser);
    expect(await screen.findByTestId("empty-spaces-state")).toHaveTextContent(
      "No documentation spaces yet"
    );
    expect(emptySpy1).toHaveBeenCalled();
    unmount();

    // 2. Search returns 0 matches
    const emptySpy2 = jest.spyOn(adminApi, "getAdminSpaces").mockResolvedValueOnce({
      spaces: [],
      page: 1,
      limit: 25,
      total: 0,
    });

    renderWithAuth(<AdminDocumentationPanel />, adminUser);
    const searchInput = await screen.findByTestId("admin-spaces-search-input");
    fireEvent.change(searchInput, { target: { value: "NonExistent" } });

    expect(await screen.findByTestId("no-search-results")).toHaveTextContent(
      "No spaces match your search"
    );
    expect(screen.getByTestId("admin-clear-search-btn")).toBeInTheDocument();
    expect(emptySpy2).toHaveBeenCalled();
  });

  test("error state with retry: displays error alert and recovers upon retry", async () => {
    let failOnce = true;
    const retrySpy = jest.spyOn(adminApi, "getAdminSpaces").mockImplementation(async () => {
      if (failOnce) {
        failOnce = false;
        throw new Error("Network error connecting to documentation admin service");
      }
      return {
        spaces: [
          {
            _id: "space-recovered",
            title: "Recovered Space",
            accessType: "all",
            updateType: "all",
            documentCount: 1,
            archivedCount: 0,
            updatedAt: "2026-10-16T00:00:00.000Z",
          },
        ],
        page: 1,
        limit: 25,
        total: 1,
      };
    });

    renderWithAuth(<AdminDocumentationPanel />, adminUser);

    expect(await screen.findByTestId("spaces-fetch-error")).toHaveTextContent(
      "Network error connecting to documentation admin service"
    );

    // Click Retry
    const retryBtn = screen.getByTestId("retry-fetch-btn");
    fireEvent.click(retryBtn);

    // Recovers
    const desktopTable = screen.getByTestId("admin-spaces-table");
    expect(await within(desktopTable).findByText("Recovered Space")).toBeInTheDocument();
    expect(screen.queryByTestId("spaces-fetch-error")).not.toBeInTheDocument();
    expect(retrySpy).toHaveBeenCalledTimes(2);
  });

  // ---------------------------------------------------------------------------
  // 8. Mobile Card View
  // ---------------------------------------------------------------------------
  test("mobile cards render space details and open Reassign and Delete modals", async () => {
    renderWithAuth(<AdminDocumentationPanel />, adminUser);

    const mobileList = await screen.findByTestId("admin-spaces-mobile-list");
    const spaceId = "65f29d20c571c48201a00001";
    const card = await within(mobileList).findByTestId(`admin-space-card-${spaceId}`);

    expect(within(card).getByTestId(`mobile-space-title-link-${spaceId}`)).toHaveAttribute(
      "href",
      `/doc/spaces/${spaceId}`
    );
    expect(within(card).getByText("Airost Intranet")).toBeInTheDocument();
    expect(within(card).getByTestId(`mobile-active-docs-count-${spaceId}`)).toHaveTextContent("8 docs");
    expect(within(card).getByTestId(`mobile-archived-docs-count-${spaceId}`)).toHaveTextContent("2 archived");

    // Reassign modal from mobile card button
    fireEvent.click(within(card).getByTestId(`mobile-reassign-owner-btn-${spaceId}`));
    expect(await screen.findByTestId("reassign-owner-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("reassign-cancel-btn"));
    await waitFor(() => {
      expect(screen.queryByTestId("reassign-owner-modal")).not.toBeInTheDocument();
    });

    // Delete modal from mobile card button
    fireEvent.click(within(card).getByTestId(`mobile-delete-space-btn-${spaceId}`));
    expect(await screen.findByTestId("admin-delete-space-modal")).toBeInTheDocument();
    expect(screen.getByTestId("delete-modal-title")).toHaveTextContent("Delete Engineering Handbook?");
  });

  // ---------------------------------------------------------------------------
  // 9. Responsive Layout (Issue #189)
  // ---------------------------------------------------------------------------
  test("stats render compact 2-column mobile grid and responsive card/table views without min-h-[280px]", async () => {
    renderWithAuth(<AdminDocumentationPanel />, adminUser);

    const statsGrid = await screen.findByTestId("admin-doc-stats");
    expect(statsGrid).toHaveClass("grid-cols-2", "lg:grid-cols-4", "gap-2.5", "sm:gap-4");
    expect(statsGrid).not.toHaveClass("grid-cols-1");

    const statCardIds = [
      "stat-card-total-spaces",
      "stat-card-active-docs",
      "stat-card-archived-docs",
      "stat-card-storage-breakdown",
    ];
    statCardIds.forEach((cardId) => {
      const card = within(statsGrid).getByTestId(cardId);
      expect(card).toBeInTheDocument();
      expect(card).toHaveClass("grid", "p-3", "sm:p-4", "gap-x-2", "sm:gap-x-3");
    });

    const mobileList = screen.getByTestId("admin-spaces-mobile-list");
    expect(mobileList).toHaveClass("md:hidden");
    expect(mobileList).not.toHaveClass("min-h-[280px]");

    const desktopTable = screen.getByTestId("admin-spaces-table");
    const desktopWrapper = desktopTable.parentElement;
    expect(desktopWrapper).toHaveClass("hidden", "md:block");
    expect(desktopWrapper).not.toHaveClass("min-h-[280px]");
  });
});
