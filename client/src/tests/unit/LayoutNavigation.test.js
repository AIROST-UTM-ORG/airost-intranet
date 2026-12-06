import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Layout from "../../app/layout/Layout";
import { AuthContext } from "../../context/authContext";

const renderLayout = (authValue, initialPath = "/") => {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<div data-testid="page-dashboard">Dashboard Page</div>} />
            <Route path="members" element={<div data-testid="page-members">Members Page</div>} />
            <Route path="projects" element={<div data-testid="page-projects">Projects Page</div>} />
            <Route path="admin" element={<div data-testid="page-admin">Admin Page</div>} />
            <Route path="doc" element={<div data-testid="page-doc">Docs Page</div>} />
            <Route path="profile" element={<div data-testid="page-profile">Profile Page</div>} />
            <Route path="login" element={<div data-testid="page-login">Login Page</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

describe("Layout responsive navigation and mobile drawer", () => {
  const originalMatchMedia = window.matchMedia;

  const mockMatchMedia = (matches) => {
    const listeners = new Set();
    window.matchMedia = jest.fn().mockImplementation((query) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: jest.fn((_, cb) => listeners.add(cb)),
      removeEventListener: jest.fn((_, cb) => listeners.delete(cb)),
      addListener: jest.fn((cb) => listeners.add(cb)),
      removeListener: jest.fn((cb) => listeners.delete(cb)),
      dispatchEvent: jest.fn(),
    }));
  };

  afterEach(() => {
    document.body.style.overflow = "";
    window.matchMedia = originalMatchMedia;
  });

  test("does not render mobile header or sidepanel when unauthenticated", () => {
    const { container } = renderLayout({ user: null, logout: jest.fn() }, "/login");

    expect(screen.getByTestId("page-login")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /open navigation menu/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Primary navigation")).not.toBeInTheDocument();
    expect(container.querySelector(".outlet--with-mobile-header")).not.toBeInTheDocument();
  });

  test("renders mobile header with logo, hamburger button, and offset outlet when authenticated", () => {
    const { container } = renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    expect(toggleButton).toBeInTheDocument();
    expect(toggleButton).toHaveAttribute("aria-expanded", "false");
    expect(toggleButton).toHaveAttribute("aria-controls", "mobile-nav-drawer");
    expect(container.querySelector(".mobile-header-logo img")).toHaveAttribute("src", "/airost-icon.jpg");
    expect(container.querySelector(".outlet--with-mobile-header")).toBeInTheDocument();
  });

  test("opens drawer on hamburger click and closes on backdrop tap, close button, and Escape", () => {
    renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    const drawer = screen.getByLabelText("Primary navigation");

    // Open via hamburger
    fireEvent.click(toggleButton);
    expect(toggleButton).toHaveAttribute("aria-expanded", "true");
    expect(drawer).toHaveClass("mobile-open");
    expect(screen.getByTestId("mobile-nav-backdrop")).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    // Close via backdrop
    fireEvent.click(screen.getByTestId("mobile-nav-backdrop"));
    expect(toggleButton).toHaveAttribute("aria-expanded", "false");
    expect(drawer).not.toHaveClass("mobile-open");
    expect(screen.queryByTestId("mobile-nav-backdrop")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");

    // Reopen and close via close button
    fireEvent.click(toggleButton);
    expect(drawer).toHaveClass("mobile-open");
    fireEvent.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(drawer).not.toHaveClass("mobile-open");

    // Reopen and close via Escape key
    fireEvent.click(toggleButton);
    expect(drawer).toHaveClass("mobile-open");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(drawer).not.toHaveClass("mobile-open");
    expect(document.body.style.overflow).toBe("");
  });

  test("closes drawer automatically when navigating to a route", () => {
    renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    const drawer = screen.getByLabelText("Primary navigation");

    fireEvent.click(toggleButton);
    expect(drawer).toHaveClass("mobile-open");

    fireEvent.click(screen.getByRole("link", { name: /members/i }));
    expect(screen.getByTestId("page-members")).toBeInTheDocument();
    expect(drawer).not.toHaveClass("mobile-open");
    expect(toggleButton).toHaveAttribute("aria-expanded", "false");
  });

  test("shows Admin link only for admin users", () => {
    const memberRender = renderLayout({
      user: { name: "Normal Member", email: "member@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });
    expect(screen.queryByRole("link", { name: /^admin$/i })).not.toBeInTheDocument();
    memberRender.unmount();

    renderLayout({
      user: { name: "Admin User", email: "admin@airost.org", positions: ["admin"] },
      logout: jest.fn(),
    });
    expect(screen.getByRole("link", { name: /^admin$/i })).toBeInTheDocument();
  });

  test("renders logout icon button in profile footer instead of primary nav list", () => {
    const { container } = renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });

    expect(screen.queryByRole("link", { name: /log out/i })).not.toBeInTheDocument();
    const profileRow = container.querySelector(".side-profile");
    expect(profileRow).toBeInTheDocument();
    const logoutBtn = within(profileRow).getByRole("button", { name: /^log out$/i });
    expect(logoutBtn).toHaveAttribute("title", "Log out");
  });

  test("opens confirmation dialog on logout click and keeps session active on cancel", () => {
    const mockLogout = jest.fn();
    renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: mockLogout,
    });

    fireEvent.click(screen.getByRole("button", { name: /^log out$/i }));
    const modal = screen.getByTestId("logout-confirm-modal");
    expect(modal).toHaveAttribute("open");
    expect(mockLogout).not.toHaveBeenCalled();

    fireEvent.click(within(modal).getByRole("button", { name: /cancel/i }));
    expect(modal).not.toHaveAttribute("open");
    expect(mockLogout).not.toHaveBeenCalled();
  });

  test("calls logout and closes drawer only after confirming in logout modal", () => {
    const mockLogout = jest.fn();
    renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: mockLogout,
    });

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    const drawer = screen.getByLabelText("Primary navigation");

    fireEvent.click(toggleButton);
    expect(drawer).toHaveClass("mobile-open");

    fireEvent.click(within(drawer).getByRole("button", { name: /^log out$/i }));
    const modal = screen.getByTestId("logout-confirm-modal");
    expect(modal).toHaveAttribute("open");
    expect(mockLogout).not.toHaveBeenCalled();

    fireEvent.click(within(modal).getByRole("button", { name: /^log out$/i }));
    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(modal).not.toHaveAttribute("open");
    expect(drawer).not.toHaveClass("mobile-open");
  });

  test("marks drawer inert and aria-hidden on mobile when closed, but interactive when open or on desktop", () => {
    mockMatchMedia(true);
    const mobileRender = renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    const mobileDrawer = screen.getByLabelText("Primary navigation");

    expect(mobileDrawer).toHaveAttribute("inert");
    expect(mobileDrawer).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(toggleButton);
    expect(mobileDrawer).not.toHaveAttribute("inert");
    expect(mobileDrawer).not.toHaveAttribute("aria-hidden");

    fireEvent.click(screen.getByRole("button", { name: /close navigation menu/i }));
    expect(mobileDrawer).toHaveAttribute("inert");
    expect(mobileDrawer).toHaveAttribute("aria-hidden", "true");
    mobileRender.unmount();

    mockMatchMedia(false);
    renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: jest.fn(),
    });

    const desktopDrawer = screen.getByLabelText("Primary navigation");
    expect(desktopDrawer).not.toHaveAttribute("inert");
    expect(desktopDrawer).not.toHaveAttribute("aria-hidden");
  });

  test("navigates to profile independently without triggering logout modal", () => {
    const mockLogout = jest.fn();
    renderLayout({
      user: { name: "Jane Member", email: "jane@airost.org", positions: ["member"] },
      logout: mockLogout,
    });

    const toggleButton = screen.getByRole("button", { name: /open navigation menu/i });
    const drawer = screen.getByLabelText("Primary navigation");

    fireEvent.click(toggleButton);
    expect(drawer).toHaveClass("mobile-open");

    fireEvent.click(screen.getByRole("link", { name: /jane member/i }));
    expect(screen.getByTestId("page-profile")).toBeInTheDocument();
    expect(drawer).not.toHaveClass("mobile-open");
    expect(mockLogout).not.toHaveBeenCalled();
    expect(screen.getByTestId("logout-confirm-modal")).not.toHaveAttribute("open");
  });
});
