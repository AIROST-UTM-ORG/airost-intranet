import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Login, { getGoogleAuthUrl } from "../../pages/Login/Login";

const renderLogin = ({ initialEntry = "/login", getPath } = {}) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<Login getPath={getPath} />} />
      </Routes>
    </MemoryRouter>
  );

describe("Login page", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  test("renders Airost branding, 5-colour accent bar, heading, subtitle, and Google sign-in link", () => {
    renderLogin();

    const logo = screen.getByRole("img", { name: "Airost logo" });
    expect(logo).toHaveAttribute("src", "/airost-icon.jpg");

    const accentBar = screen.getByTestId("airost-accent-bar");
    expect(accentBar).toHaveAttribute("aria-hidden", "true");
    expect(accentBar.children).toHaveLength(5);
    expect(screen.getByTestId("accent-segment-blue")).toHaveClass("bg-[#12affe]");
    expect(screen.getByTestId("accent-segment-purple")).toHaveClass("bg-[#9812ff]");
    expect(screen.getByTestId("accent-segment-magenta")).toHaveClass("bg-[#e20e72]");
    expect(screen.getByTestId("accent-segment-orange")).toHaveClass("bg-[#ff9213]");
    expect(screen.getByTestId("accent-segment-green")).toHaveClass("bg-[#4aec29]");

    expect(
      screen.getByRole("heading", { level: 1, name: "Airost Intranet" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sign in with your club Google account.")
    ).toBeInTheDocument();

    const signInLink = screen.getByRole("link", { name: /login with google/i });
    expect(signInLink).toHaveAttribute("href", "/auth/google");

    const googleIcon = signInLink.querySelector("img");
    expect(googleIcon).toBeInTheDocument();
    expect(googleIcon).toHaveAttribute("alt", "");
    expect(googleIcon).toHaveAttribute("aria-hidden", "true");

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("getGoogleAuthUrl returns relative /auth/google outside development", () => {
    process.env.NODE_ENV = "production";
    process.env.REACT_APP_API_URL = "https://api.example.com/api";

    expect(getGoogleAuthUrl()).toBe("/auth/google");
  });

  test("getGoogleAuthUrl defaults to port 4000 in development when REACT_APP_API_URL is unset", () => {
    process.env.NODE_ENV = "development";
    delete process.env.REACT_APP_API_URL;

    expect(getGoogleAuthUrl()).toBe(
      `${window.location.protocol}//${window.location.hostname}:4000/auth/google`
    );
  });

  test("getGoogleAuthUrl uses configured REACT_APP_API_URL origin in development", () => {
    process.env.NODE_ENV = "development";
    process.env.REACT_APP_API_URL = "https://dev-api.airost.org/api/v1";

    expect(getGoogleAuthUrl()).toBe("https://dev-api.airost.org/auth/google");
  });

  test("getGoogleAuthUrl falls back to port 4000 for relative or non-http REACT_APP_API_URL", () => {
    process.env.NODE_ENV = "development";
    const expectedFallback = `${window.location.protocol}//${window.location.hostname}:4000/auth/google`;

    process.env.REACT_APP_API_URL = "/api";
    expect(getGoogleAuthUrl()).toBe(expectedFallback);

    process.env.REACT_APP_API_URL = "javascript:alert(1)";
    expect(getGoogleAuthUrl()).toBe(expectedFallback);
  });

  test("calls getPath with '/' when no prior route state exists", () => {
    const getPath = jest.fn();
    renderLogin({ getPath });

    expect(getPath).toHaveBeenCalledTimes(1);
    expect(getPath).toHaveBeenCalledWith("/");
  });

  test("calls getPath with location.state.from.pathname when redirected from a protected route", () => {
    const getPath = jest.fn();
    renderLogin({
      initialEntry: {
        pathname: "/login",
        state: { from: { pathname: "/projects/42" } },
      },
      getPath,
    });

    expect(getPath).toHaveBeenCalledTimes(1);
    expect(getPath).toHaveBeenCalledWith("/projects/42");
  });

  test("renders fallback alert when an error message is passed in route state", () => {
    renderLogin({
      initialEntry: {
        pathname: "/login",
        state: { error: "Your session has expired. Please sign in again." },
      },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your session has expired. Please sign in again."
    );
  });

  test("renders mapped alert for known error query params and safe fallback for unknown values", () => {
    const { unmount } = renderLogin({
      initialEntry: "/login?error=unauthorized",
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your account is not authorized to access Airost Intranet."
    );
    unmount();

    renderLogin({
      initialEntry: "/login?error=arbitrary_untrusted_text",
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Sign-in could not be completed. Please try again with your club Google account."
    );
  });
});
