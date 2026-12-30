import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import apiClient from "../../../shared/api/client";
import Documentation, { parseDocPath } from "../../../features/documentation";
import {
  resetMockData,
  setMockScenario,
  setUseMock,
} from "../../../features/documentation/shared/api/mockData";
import { MockScenarios } from "../../../features/documentation/shared/constants";
import {
  listProjects,
  listMembers,
} from "../../../features/documentation/spaces/api/spaceApi";

jest.mock("../../../shared/api/client", () => {
  const { normalizeResponse } = jest.requireActual("../../../shared/api/normalizeResponse");
  const { normalizeError } = jest.requireActual("../../../shared/api/normalizeError");
  const mockClient = {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    put: jest.fn(),
    delete: jest.fn(),
    request: jest.fn(),
  };
  const apiRequest = async (config) => {
    try {
      const method = (config?.method || "get").toLowerCase();
      const response =
        typeof mockClient[method] === "function"
          ? await mockClient[method](config.url, config)
          : await mockClient.request(config);
      return normalizeResponse(response);
    } catch (error) {
      if (error?.__CANCEL__ || error?.code === "ERR_CANCELED") {
        throw error;
      }
      throw normalizeError(error);
    }
  };
  return {
    __esModule: true,
    default: mockClient,
    apiClient: mockClient,
    apiRequest,
    resetAuthUnauthorizedLock: jest.fn(),
  };
});

describe("Documentation Feature - All 14 Screens", () => {
  beforeEach(() => {
    resetMockData();
  });

  // Helper to render wrapped in MemoryRouter
  const renderDocumentation = async () => {
    const utils = render(
      <MemoryRouter initialEntries={["/doc"]}>
        <Documentation />
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.queryByTestId("spaces-loading")).not.toBeInTheDocument();
    });
    return utils;
  };

  // -------------------------------------------------------------------------
  // Screen 1: Documentation — All spaces
  // -------------------------------------------------------------------------
  test("Screen 1: Renders default all spaces populated list with correct totals and metadata", async () => {
    await renderDocumentation();

    // Page Header
    expect(await screen.findByTestId("documentation-title")).toHaveTextContent("Documentation");
    expect(
      screen.getByText("Keep project knowledge together. Store and open links to Google Docs and Drive.")
    ).toBeInTheDocument();
    expect(screen.getByTestId("add-space-btn")).toBeInTheDocument();

    // Summary heading
    const summary = await screen.findByTestId("spaces-summary");
    expect(summary).toHaveTextContent("4 spaces · 20 documents");

    // All 4 Seed Spaces
    expect(screen.getByText("Engineering Handbook")).toBeInTheDocument();
    expect(screen.getByText("Property App Handbook")).toBeInTheDocument();
    expect(screen.getByText("Solver Research")).toBeInTheDocument();
    expect(screen.getByText("Team Handbook")).toBeInTheDocument();

    // Metadata formats
    expect(screen.getByText("Project: Airost Intranet")).toBeInTheDocument();
    expect(screen.getByText("No project · Standalone space")).toBeInTheDocument();

    // Open buttons
    const openBtns = screen.getAllByText("Open");
    expect(openBtns.length).toBe(4);
  });

  // -------------------------------------------------------------------------
  // Screen 2: Documentation — First use
  // -------------------------------------------------------------------------
  test("Screen 2: Renders First Use empty state when 0 spaces exist", async () => {
    setMockScenario(MockScenarios.FIRST_USE);
    await renderDocumentation();

    // Summary heading says 0 spaces
    expect(await screen.findByTestId("spaces-summary")).toHaveTextContent("0 spaces");

    // First use card elements
    expect(screen.getByTestId("first-use-card")).toBeInTheDocument();
    expect(screen.getByText("A home for your documentation")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Create your first Documentation Space, then add links to Google Docs or Drive. Connect it to a project or keep it open to the team."
      )
    ).toBeInTheDocument();

    const cta = screen.getByTestId("create-first-space-btn");
    expect(cta).toBeInTheDocument();

    // Clicking CTA navigates to Create Space
    fireEvent.click(cta);
    expect(await screen.findByTestId("space-form-title")).toHaveTextContent(
      "Create Documentation Space"
    );
  });

  // -------------------------------------------------------------------------
  // Screen 3: Documentation — No search results & Search Filtering
  // -------------------------------------------------------------------------
  test("Screen 3: Renders No Search Results when query has 0 matches, and allows clearing search", async () => {
    await renderDocumentation();

    const searchInput = await screen.findByTestId("spaces-search-input");

    // Filter down to Engineering
    fireEvent.change(searchInput, { target: { value: "Engineering" } });
    expect(screen.getByText("Engineering Handbook")).toBeInTheDocument();
    expect(screen.queryByText("Property App Handbook")).not.toBeInTheDocument();

    // Type query with no matches
    fireEvent.change(searchInput, { target: { value: "marketing" } });
    expect(await screen.findByTestId("search-results-summary")).toHaveTextContent("0 spaces found");
    expect(screen.getByTestId("no-search-results-card")).toBeInTheDocument();
    expect(screen.getByText("No spaces found for “marketing”")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Try another space title or project name, or clear your search to see all Documentation Spaces."
      )
    ).toBeInTheDocument();

    // Clear via CTA button
    const clearCta = screen.getByTestId("clear-search-cta");
    fireEvent.click(clearCta);

    // All spaces restored
    expect(await screen.findByText("Engineering Handbook")).toBeInTheDocument();
    expect(screen.getByText("Property App Handbook")).toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Screen 4: Documentation — Manager space menu
  // -------------------------------------------------------------------------
  test("Screen 4: Clicking overflow menu on space card shows a single Edit space & permissions action", async () => {
    await renderDocumentation();

    const menuTrigger = await screen.findByTestId(
      "space-menu-trigger-65f29d20c571c48201a00001"
    );
    fireEvent.click(menuTrigger);

    const editMenuItem = await screen.findByTestId("edit-space-menu-item");

    expect(editMenuItem).toHaveTextContent("Edit space & permissions");
    // The duplicate Manage permissions action no longer exists (Issue #188)
    expect(screen.queryByTestId("manage-permissions-menu-item")).not.toBeInTheDocument();
    expect(screen.queryByText("Manage permissions")).not.toBeInTheDocument();

    // Clicking Edit space navigates to Screen 7 (Edit Documentation Space)
    fireEvent.click(editMenuItem);
    expect(await screen.findByTestId("space-form-title")).toHaveTextContent(
      "Edit Documentation Space"
    );
    expect(screen.getByTestId("space-form-subtitle")).toHaveTextContent(
      "Engineering Handbook · Manager access"
    );
  });

  // -------------------------------------------------------------------------
  // Screen 5 & 6: Create Space (Project linked vs Standalone) & Member Picker
  // -------------------------------------------------------------------------
  test("Screen 5 & 6: Create Space toggles dynamic subtitle and Project members radio based on project selection", async () => {
    await renderDocumentation();

    const addBtn = await screen.findByTestId("add-space-btn");
    fireEvent.click(addBtn);

    expect(await screen.findByTestId("space-form-title")).toHaveTextContent(
      "Create Documentation Space"
    );

    const projectSelect = screen.getByTestId("space-project-select");

    // Default: select project "Airost Intranet"
    fireEvent.change(projectSelect, {
      target: { value: "65f29d20c571c48201a11111" },
    });

    // Screen 5 subtitle
    expect(screen.getByTestId("space-form-subtitle")).toHaveTextContent(
      "Organize external document links and choose who can access and update them."
    );
    // "Project members" radio options are present
    expect(screen.getByTestId("access-radio-project-members")).toBeInTheDocument();
    expect(screen.getByTestId("update-radio-project-members")).toBeInTheDocument();

    // Toggle to Standalone ("No project") -> Screen 6
    fireEvent.change(projectSelect, { target: { value: "" } });

    // Screen 6 subtitle
    expect(screen.getByTestId("space-form-subtitle")).toHaveTextContent(
      "A standalone space brings shared knowledge together without linking to a project."
    );
    // "Project members" radio options are REMOVED per Screen 6 specification
    expect(screen.queryByTestId("access-radio-project-members")).not.toBeInTheDocument();
    expect(screen.queryByTestId("update-radio-project-members")).not.toBeInTheDocument();

    // Select "Selected members"
    fireEvent.click(screen.getByTestId("update-radio-selected"));

    // Open MemberPicker dropdown
    const pickerTrigger = screen.getByTestId("member-picker-trigger");
    fireEvent.click(pickerTrigger);

    // Verify member checkboxes
    const jessCheckbox = await screen.findByTestId("member-checkbox-Jess");
    fireEvent.click(jessCheckbox);

    // Pill added with remove button
    expect(screen.getByTestId("remove-member-Jess")).toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Screen 7: Edit Documentation Space (Manager)
  // -------------------------------------------------------------------------
  test("Screen 7: Edit Documentation Space submits updated space details", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    // Click Update access chip to open Edit Space
    const updateChip = await screen.findByTestId("update-access-badge");
    fireEvent.click(updateChip);

    expect(await screen.findByTestId("space-form-title")).toHaveTextContent(
      "Edit Documentation Space"
    );
    const titleInput = screen.getByTestId("space-title-input");
    expect(titleInput).toHaveValue("Engineering Handbook");

    // Modify title
    fireEvent.change(titleInput, { target: { value: "Engineering Handbook (Updated)" } });
    fireEvent.click(screen.getByTestId("submit-space-btn"));

    // Returns to space detail with updated title
    expect(await screen.findByTestId("space-detail-title")).toHaveTextContent(
      "Engineering Handbook (Updated)"
    );
  });

  // -------------------------------------------------------------------------
  // Screen 8 & 9: Space Detail (Update access), Tabs, and Document Menu Archive Flow
  // -------------------------------------------------------------------------
  test("Screen 8 & 9: Space Detail view with tabs, open links, and document archiving", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    expect(await screen.findByTestId("space-detail-title")).toHaveTextContent(
      "Engineering Handbook"
    );

    // Area tabs rendered with correct counts
    expect(screen.getByTestId("area-tab-general")).toHaveTextContent("General2");
    expect(screen.getByTestId("area-tab-development")).toHaveTextContent("Development2");
    expect(screen.getByTestId("area-tab-deployment")).toHaveTextContent("Deployment0");

    // Screen 8 active area is Development by default: 2 documents
    expect(screen.getByTestId("current-area-title")).toHaveTextContent("Development");
    expect(screen.getByTestId("current-area-count")).toHaveTextContent("2 documents");

    // Active documents rendered
    expect(screen.getByText("Database Schema")).toBeInTheDocument();
    expect(screen.getByText("API Reference")).toBeInTheDocument();

    // Verify Open button link attributes (security)
    const openLink = screen.getByTestId(
      "open-document-btn-65f29d20c571c48201a55551"
    );
    expect(openLink).toHaveAttribute("target", "_blank");
    expect(openLink).toHaveAttribute("rel", "noopener noreferrer");

    // Screen 9: Open Document menu
    const docMenuTrigger = screen.getByTestId(
      "doc-menu-trigger-65f29d20c571c48201a55551"
    );
    fireEvent.click(docMenuTrigger);

    const archiveBtn = await screen.findByTestId("archive-doc-menu-item");
    expect(screen.getByTestId("edit-doc-menu-item")).toBeInTheDocument();

    // Archive the document
    fireEvent.click(archiveBtn);

    // After archiving, active count is 1, and archived count becomes 3
    await waitFor(() => {
      expect(screen.getByTestId("current-area-count")).toHaveTextContent("1 document");
    });
    await waitFor(() => {
      expect(screen.getByTestId("archived-documents-link")).toHaveTextContent(
        "Archived Documents (3)"
      );
    });
  });


  // -------------------------------------------------------------------------
  // Screen 10: Space Detail — Empty Deployment area
  // -------------------------------------------------------------------------
  test("Screen 10: Empty Deployment area renders specific empty state copy and Add Document button", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    // Click Deployment tab (0 docs)
    const deploymentTab = await screen.findByTestId("area-tab-deployment");
    fireEvent.click(deploymentTab);

    expect(screen.getByTestId("empty-area-card")).toBeInTheDocument();
    expect(screen.getByTestId("empty-area-heading")).toHaveTextContent(
      "No documents in Deployment yet"
    );
    expect(screen.getByTestId("empty-area-desc")).toHaveTextContent(
      "Add a link to a release checklist, hosting guide or deployment runbook in Google Docs or Drive."
    );

    const addDocBtn = screen.getByTestId("empty-area-add-doc-btn");
    expect(addDocBtn).toBeInTheDocument();

    // Clicking Add Document from empty area pre-selects Deployment
    fireEvent.click(addDocBtn);
    expect(await screen.findByTestId("doc-form-title")).toHaveTextContent("Add Document");
    expect(screen.getByTestId("area-select-trigger")).toHaveTextContent("Deployment");
  });

  // -------------------------------------------------------------------------
  // Space header: Add Document button shows a single plus sign (Issue #187)
  // -------------------------------------------------------------------------
  test("Space header Add Document button renders a single plus icon and no literal plus in the label", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    const addDocBtn = await screen.findByTestId("add-document-btn");
    expect(addDocBtn).toHaveTextContent(/^Add Document$/);
    expect(addDocBtn.textContent).not.toContain("+");
    expect(addDocBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // Screen 11: Documentation Space — Read-only mode
  // -------------------------------------------------------------------------
  test("Screen 11: Read-only mode hides Add Document, Archived Documents link, and card overflow menus", async () => {
    setMockScenario(MockScenarios.READ_ONLY);
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    // Read-only badge displayed
    expect(await screen.findByTestId("read-only-badge")).toHaveTextContent("Read-only");

    // Add Document button hidden
    expect(screen.queryByTestId("add-document-btn")).not.toBeInTheDocument();

    // Archived Documents link hidden
    expect(screen.queryByTestId("archived-documents-link")).not.toBeInTheDocument();

    // Document card overflow trigger hidden
    expect(
      screen.queryByTestId("doc-menu-trigger-65f29d20c571c48201a55551")
    ).not.toBeInTheDocument();

    // Open button still visible
    expect(
      screen.getByTestId("open-document-btn-65f29d20c571c48201a55551")
    ).toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Screen 12: Add Document — External link
  // -------------------------------------------------------------------------
  test("Screen 12: Add Document validates HTTPS scheme and creates document link", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    const addDocBtn = await screen.findByTestId("add-document-btn");
    fireEvent.click(addDocBtn);

    expect(await screen.findByTestId("doc-form-title")).toHaveTextContent("Add Document");

    const titleInput = screen.getByTestId("doc-title-input");
    const linkInput = screen.getByTestId("doc-link-input");

    // Try invalid protocol (http://)
    fireEvent.change(titleInput, { target: { value: "CI/CD Pipeline Runbook" } });
    fireEvent.change(linkInput, { target: { value: "http://example.com/doc" } });
    fireEvent.click(screen.getByTestId("submit-doc-btn"));

    // Validation error appears
    expect(await screen.findByText("Only HTTPS URLs are allowed")).toBeInTheDocument();

    // Fix to valid HTTPS URL
    fireEvent.change(linkInput, {
      target: { value: "https://docs.google.com/document/d/1cicd-guide" },
    });
    fireEvent.click(screen.getByTestId("submit-doc-btn"));

    // Saved and back to space detail
    expect(await screen.findByText("CI/CD Pipeline Runbook")).toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Screen 13: Edit Document — Link record
  // -------------------------------------------------------------------------
  test("Screen 13: Edit Document displays saved link preview and allows optional link replacement", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    const menuTrigger = await screen.findByTestId(
      "doc-menu-trigger-65f29d20c571c48201a55551"
    );
    fireEvent.click(menuTrigger);

    const editBtn = await screen.findByTestId("edit-doc-menu-item");
    fireEvent.click(editBtn);

    expect(await screen.findByTestId("doc-form-title")).toHaveTextContent("Edit Document");

    // Title is prefilled
    const titleInput = screen.getByTestId("doc-title-input");
    expect(titleInput).toHaveValue("Database Schema");

    // Saved link box exists
    expect(screen.getByTestId("saved-link-box")).toBeInTheDocument();
    expect(screen.getByText("Google Docs")).toBeInTheDocument();
    expect(screen.getByText("An external document link is saved.")).toBeInTheDocument();

    // Leave replace link empty, change title only
    fireEvent.change(titleInput, { target: { value: "Database Schema v2" } });
    fireEvent.click(screen.getByTestId("submit-doc-btn"));

    // Updated in space detail
    expect(await screen.findByText("Database Schema v2")).toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Screen 14: Archived Documents — Restore access
  // -------------------------------------------------------------------------
  test("Screen 14: Archived Documents view lists archived links and allows restoring to active area", async () => {
    await renderDocumentation();

    const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
    fireEvent.click(openBtn);

    const archivedLink = await screen.findByTestId("archived-documents-link");
    fireEvent.click(archivedLink);

    expect(await screen.findByTestId("archived-page-title")).toHaveTextContent(
      "Archived Documents"
    );
    expect(screen.getByTestId("archived-metadata")).toHaveTextContent(
      "Engineering Handbook · Project: Airost Intranet"
    );
    expect(screen.getByTestId("archived-count-heading")).toHaveTextContent(
      "2 archived documents"
    );

    // Archived cards
    expect(screen.getByText("Database Schema (legacy)")).toBeInTheDocument();
    expect(screen.getByText("API Reference (legacy)")).toBeInTheDocument();

    // Click Restore on the first archived document
    const restoreBtn = screen.getByTestId(
      "restore-doc-btn-65f29d20c571c48201a55591"
    );
    fireEvent.click(restoreBtn);

    // Count updates to 1 archived document
    await waitFor(() => {
      expect(screen.getByTestId("archived-count-heading")).toHaveTextContent(
        "1 archived document"
      );
    });

    // Go back to space detail
    const backBtn = screen.getByTestId("back-to-space-btn");
    fireEvent.click(backBtn);

    // Active documents in Development now includes the restored document!
    expect(await screen.findByText("Database Schema (legacy)")).toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Review Feedback Verification: Deep Links & Navigation
  // -------------------------------------------------------------------------
  test("Deep Link: Directly routes to /doc/spaces/new and renders Create Space screen", async () => {
    render(
      <MemoryRouter initialEntries={["/doc/spaces/new"]}>
        <Documentation />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("space-form-title")).toHaveTextContent(
      "Create Documentation Space"
    );
  });

  test("Deep Link: Directly routes to /doc/spaces/:id and renders Space Detail screen", async () => {
    render(
      <MemoryRouter initialEntries={["/doc/spaces/65f29d20c571c48201a00001"]}>
        <Documentation />
      </MemoryRouter>
    );

    expect(await screen.findByTestId("space-detail-title")).toHaveTextContent(
      "Engineering Handbook"
    );
  });

  test("Legacy URL Fallback: Single-segment /doc/legacy-id returns null from parseDocPath and renders Spaces List screen", async () => {
    expect(parseDocPath("/doc/legacy-id")).toBeNull();

    render(
      <MemoryRouter initialEntries={["/doc/legacy-id"]}>
        <Documentation />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByTestId("spaces-loading")).not.toBeInTheDocument();
    });

    expect(await screen.findByTestId("spaces-list-screen")).toBeInTheDocument();
    expect(screen.getByTestId("documentation-title")).toHaveTextContent("Documentation");
    expect(screen.getByText("Engineering Handbook")).toBeInTheDocument();
  });

  test("Cancel Space Edit: Canceling edit started from Spaces List returns to Spaces List", async () => {
    await renderDocumentation();

    // Click overflow menu on space card
    const trigger = await screen.findByTestId("space-menu-trigger-65f29d20c571c48201a00001");
    fireEvent.click(trigger);

    // Click Edit space
    const editMenuItem = await screen.findByTestId("edit-space-menu-item");
    fireEvent.click(editMenuItem);

    expect(await screen.findByTestId("space-form-title")).toHaveTextContent(
      "Edit Documentation Space"
    );

    // Click Cancel
    const cancelBtn = screen.getByTestId("cancel-space-btn");
    fireEvent.click(cancelBtn);

    // Should return to Spaces List, NOT Space Detail
    expect(await screen.findByTestId("documentation-title")).toHaveTextContent("Documentation");
    expect(screen.queryByTestId("space-detail-screen")).not.toBeInTheDocument();
  });

  // -------------------------------------------------------------------------
  // Project & User Fetch Failure Error Handling (No silent mock fallback)
  // -------------------------------------------------------------------------
  describe("Project & User Fetch Failure Error Handling", () => {
    afterEach(() => {
      setUseMock(true);
    });

    test("listProjects rethrows error instead of returning SEED_PROJECTS when real API fails", async () => {
      setUseMock(false);
      apiClient.get.mockImplementationOnce(() =>
        Promise.reject(new Error("Network Error"))
      );
      await expect(listProjects()).rejects.toThrow("Network Error");
    });

    test("listMembers rethrows error instead of returning SEED_USERS when real API fails", async () => {
      setUseMock(false);
      apiClient.get.mockImplementationOnce(() =>
        Promise.reject(new Error("Unauthorized"))
      );
      await expect(listMembers()).rejects.toThrow("Unauthorized");
    });

    test("projects fetch failure: error is surfaced, no seed data shown, and form submit stays blocked", async () => {
      setUseMock(false);
      apiClient.get.mockImplementation((url) => {
        if (url === "/projects") {
          return Promise.reject(new Error("Network Error: Failed to fetch projects"));
        }
        if (url === "/user/users") {
          return Promise.resolve({ status: 200, data: { success: true, data: [] } });
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      render(
        <MemoryRouter initialEntries={["/doc/spaces/new"]}>
          <Documentation />
        </MemoryRouter>
      );

      // Verify error banner is surfaced
      const errorBanner = await screen.findByTestId("projects-error-banner");
      expect(errorBanner).toHaveTextContent("Network Error: Failed to fetch projects");
      expect(screen.getByTestId("projects-error-text")).toHaveTextContent(
        "Network Error: Failed to fetch projects"
      );

      // Verify no seed projects are rendered in select
      const select = screen.getByTestId("space-project-select");
      expect(within(select).queryByText("Airost Intranet")).not.toBeInTheDocument();
      expect(within(select).queryByText("Property Management App")).not.toBeInTheDocument();
      expect(select).toBeDisabled();

      // Verify form submit button is disabled / blocked
      const submitBtn = screen.getByTestId("submit-space-btn");
      expect(submitBtn).toBeDisabled();
    });

    test("users fetch failure: error is surfaced, no seed data shown, and form submit stays blocked", async () => {
      setUseMock(false);
      apiClient.get.mockImplementation((url) => {
        if (url === "/projects") {
          return Promise.resolve({ status: 200, data: { success: true, data: [] } });
        }
        if (url === "/user/users") {
          return Promise.reject(new Error("Server Error: Failed to fetch members"));
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      render(
        <MemoryRouter initialEntries={["/doc/spaces/new"]}>
          <Documentation />
        </MemoryRouter>
      );

      // Verify error banner is surfaced
      const errorBanner = await screen.findByTestId("members-error-banner");
      expect(errorBanner).toHaveTextContent("Server Error: Failed to fetch members");

      // Verify form submit button is disabled / blocked
      const submitBtn = screen.getByTestId("submit-space-btn");
      expect(submitBtn).toBeDisabled();
    });

    test("spaces list initial load project failure surfaces error with retry option and renders no seed data", async () => {
      setUseMock(false);
      apiClient.get.mockImplementation((url) => {
        if (url === "/projects") {
          return Promise.reject(new Error("Failed to load projects"));
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      render(
        <MemoryRouter initialEntries={["/doc"]}>
          <Documentation />
        </MemoryRouter>
      );

      // Error surfaced on spaces list
      const errorCard = await screen.findByTestId("spaces-error");
      expect(errorCard).toHaveTextContent("Failed to load projects");
      expect(within(errorCard).getByRole("button", { name: /retry/i })).toBeInTheDocument();

      // No seed spaces or project data rendered
      expect(screen.queryByText("Engineering Handbook")).not.toBeInTheDocument();
      expect(screen.queryByText("Property App Handbook")).not.toBeInTheDocument();
    });

    test("success path: real projects and users load successfully and allow form submit", async () => {
      setUseMock(false);
      apiClient.get.mockImplementation((url) => {
        if (url === "/projects") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: [{ _id: "65f29d20c571c48201a99999", title: "Real Project Beta" }],
            },
          });
        }
        if (url === "/user/users") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: [{ _id: "65f29d20c571c48201a88888", name: "Real User", email: "user@airost.com" }],
            },
          });
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      render(
        <MemoryRouter initialEntries={["/doc/spaces/new"]}>
          <Documentation />
        </MemoryRouter>
      );

      // Verify no error banners
      expect(screen.queryByTestId("projects-error-banner")).not.toBeInTheDocument();
      expect(screen.queryByTestId("members-error-banner")).not.toBeInTheDocument();

      // Real project is loaded in select
      const select = await screen.findByTestId("space-project-select");
      await waitFor(() => {
        expect(within(screen.getByTestId("space-project-select")).getByText("Real Project Beta")).toBeInTheDocument();
      });
      expect(select).not.toBeDisabled();
      // No mock seeds
      expect(within(select).queryByText("Airost Intranet")).not.toBeInTheDocument();

      // Submit button is enabled
      const submitBtn = screen.getByTestId("submit-space-btn");
      expect(submitBtn).not.toBeDisabled();
    });

    test("listMembers rejects with a normalized error when real API returns a non-array response", async () => {
      setUseMock(false);
      apiClient.get.mockImplementationOnce(() =>
        Promise.resolve({ status: 200, data: { success: true, data: { message: "Invalid payload format" } } })
      );
      await expect(listMembers()).rejects.toThrow("Failed to fetch members: invalid response format");
    });

    test("listMembers returns an empty array when real API returns an empty array (does not return seed data)", async () => {
      setUseMock(false);
      apiClient.get.mockImplementationOnce(() =>
        Promise.resolve({ status: 200, data: { success: true, data: [] } })
      );
      const members = await listMembers();
      expect(members).toEqual([]);
      expect(members).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ name: "Alice Admin" })])
      );
    });

    test("handleStartEditSpace: getSpace failure shows error alert with retry and does not open edit form", async () => {
      setUseMock(false);
      apiClient.get.mockImplementation((url) => {
        if (url === "/airost/doc/spaces") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: [
                {
                  _id: "space-target-1",
                  title: "Alpha Space",
                  description: "Alpha Space Description",
                  canManage: true,
                  canUpdate: true,
                },
              ],
            },
          });
        }
        if (url === "/projects") {
          return Promise.resolve({ status: 200, data: { success: true, data: [] } });
        }
        if (url === "/user/users") {
          return Promise.resolve({ status: 200, data: { success: true, data: [] } });
        }
        if (url === "/airost/doc/spaces/space-target-1") {
          return Promise.reject(new Error("Network Error: Failed to fetch full space details"));
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      render(
        <MemoryRouter initialEntries={["/doc"]}>
          <Documentation />
        </MemoryRouter>
      );

      // Wait for space card to appear on spaces list
      expect(await screen.findByText("Alpha Space")).toBeInTheDocument();

      // Open overflow menu on the space card
      const menuBtn = screen.getByTestId("space-menu-trigger-space-target-1");
      fireEvent.click(menuBtn);

      // Click "Edit space"
      const editBtn = await screen.findByTestId("edit-space-menu-item");
      fireEvent.click(editBtn);

      // Verify error banner is surfaced with retry button
      const errorBanner = await screen.findByTestId("edit-space-error-banner");
      expect(errorBanner).toHaveTextContent("Network Error: Failed to fetch full space details");
      expect(within(errorBanner).getByTestId("retry-edit-space-btn")).toBeInTheDocument();

      // Verify edit form is NOT opened and user remains on spaces list
      expect(screen.queryByTestId("space-form-screen")).not.toBeInTheDocument();
      expect(screen.getByTestId("spaces-list-screen")).toBeInTheDocument();

      // Click retry when next attempt succeeds
      apiClient.get.mockImplementation((url) => {
        if (url === "/airost/doc/spaces/space-target-1") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: {
                _id: "space-target-1",
                title: "Alpha Space",
                description: "Alpha Space Description",
                canManage: true,
                canUpdate: true,
              },
            },
          });
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      const retryBtn = within(errorBanner).getByTestId("retry-edit-space-btn");
      fireEvent.click(retryBtn);

      // Now edit form opens successfully and error banner is cleared
      expect(await screen.findByTestId("space-form-screen")).toBeInTheDocument();
      expect(screen.queryByTestId("edit-space-error-banner")).not.toBeInTheDocument();
    });
  });

  // -------------------------------------------------------------------------
  // Responsive Layout & Edge Cases (Issue #157)
  // -------------------------------------------------------------------------
  describe("Responsive Layout & Edge Cases", () => {
    afterEach(() => {
      setUseMock(true);
    });

    test("SpaceCard and DocumentCard wrap long titles/descriptions cleanly and keep action triggers accessible", async () => {
      setUseMock(false);
      const longSpaceTitle =
        "SuperLongDocumentationSpaceTitleForMobileViewportWrappingVerificationWithoutOverflow";
      const longSpaceDesc =
        "A very long description explaining the architecture, onboarding, and release procedures for narrow mobile viewports.";
      const longDocTitle =
        "ExtremelyLongDocumentTitleThatShouldWrapCleanlyOn360pxMobileScreensWithoutCollidingWithActions";

      apiClient.get.mockImplementation((url) => {
        if (url === "/airost/doc/spaces") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: [
                {
                  _id: "space-long-1",
                  title: longSpaceTitle,
                  description: longSpaceDesc,
                  activeDocumentCount: 1,
                  canManage: true,
                  canUpdate: true,
                },
              ],
            },
          });
        }
        if (url === "/airost/doc/spaces/space-long-1") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: {
                _id: "space-long-1",
                title: longSpaceTitle,
                description: longSpaceDesc,
                activeDocumentCount: 1,
                canManage: true,
                canUpdate: true,
                areaCounts: { development: 1 },
              },
            },
          });
        }
        if (url === "/airost/doc/spaces/space-long-1/documents") {
          return Promise.resolve({
            status: 200,
            data: {
              success: true,
              data: [
                {
                  _id: "doc-long-1",
                  title: longDocTitle,
                  provider: "google_docs",
                  url: "https://docs.google.com/document/d/long-doc",
                  area: "development",
                  archived: false,
                },
              ],
            },
          });
        }
        return Promise.resolve({ status: 200, data: { success: true, data: [] } });
      });

      render(
        <MemoryRouter initialEntries={["/doc"]}>
          <Documentation />
        </MemoryRouter>
      );

      const spaceCard = await screen.findByTestId("space-card-space-long-1");
      const spaceHeading = within(spaceCard).getByText(longSpaceTitle);
      const spaceDescEl = within(spaceCard).getByText(longSpaceDesc);
      expect(spaceHeading).toHaveClass("break-words");
      expect(spaceDescEl).toHaveClass("break-words");
      expect(spaceHeading.closest(".min-w-0")).not.toBeNull();
      expect(screen.getByTestId("space-menu-trigger-space-long-1")).toBeEnabled();

      const openSpaceBtn = screen.getByTestId("open-space-btn-space-long-1");
      expect(openSpaceBtn).toBeEnabled();
      fireEvent.click(openSpaceBtn);

      const docCard = await screen.findByTestId("document-card-doc-long-1");
      const docHeading = within(docCard).getByText(longDocTitle);
      expect(docHeading).toHaveClass("break-words");
      expect(docHeading.closest(".min-w-0")).not.toBeNull();
      expect(screen.getByTestId("open-document-btn-doc-long-1")).toHaveAttribute(
        "href",
        "https://docs.google.com/document/d/long-doc"
      );
      expect(screen.getByTestId("doc-menu-trigger-doc-long-1")).toBeEnabled();
    });

    test("AreaTabs renders all 6 area tabs inside a horizontally scrollable min-w-0 container and supports selection", async () => {
      await renderDocumentation();

      const openBtn = await screen.findByTestId("open-space-btn-65f29d20c571c48201a00001");
      fireEvent.click(openBtn);

      const areaKeys = [
        "general",
        "requirements",
        "design",
        "development",
        "testing",
        "deployment",
      ];

      const firstTab = await screen.findByTestId(`area-tab-${areaKeys[0]}`);
      const scrollContainer = firstTab.parentElement;
      expect(scrollContainer).toHaveClass("overflow-x-auto");
      expect(scrollContainer).toHaveClass("min-w-0");

      areaKeys.forEach((key) => {
        expect(screen.getByTestId(`area-tab-${key}`)).toBeInTheDocument();
      });

      fireEvent.click(screen.getByTestId("area-tab-testing"));
      expect(screen.getByTestId("current-area-title")).toHaveTextContent("Testing");
    });

    test("MemberPicker renders selected pills with min-w-0/truncate and keeps search usable with multiple selections", async () => {
      await renderDocumentation();

      fireEvent.click(await screen.findByTestId("add-space-btn"));
      expect(await screen.findByTestId("space-form-screen")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("update-radio-selected"));
      const trigger = screen.getByTestId("member-picker-trigger");
      expect(trigger).toHaveClass("min-w-0");

      fireEvent.click(trigger);
      const dropdown = await screen.findByTestId("member-picker-dropdown");
      expect(dropdown).toBeInTheDocument();

      fireEvent.click(await screen.findByTestId("member-checkbox-Jess"));
      fireEvent.click(screen.getByTestId("member-checkbox-Chang Xi"));

      const jessRemoveBtn = within(trigger).getByTestId("remove-member-Jess");
      const jessPill = jessRemoveBtn.parentElement;
      expect(jessPill).toHaveClass("min-w-0");
      expect(within(jessPill).getByText("Jess")).toHaveClass("truncate");
      expect(within(trigger).getByTestId("remove-member-Chang Xi")).toBeInTheDocument();

      const searchInput = screen.getByTestId("member-picker-search");
      fireEvent.change(searchInput, { target: { value: "Wesley" } });
      expect(screen.getByTestId("member-checkbox-Wesley")).toBeInTheDocument();
      expect(screen.queryByTestId("member-checkbox-Jess")).not.toBeInTheDocument();
    });
  });
});
