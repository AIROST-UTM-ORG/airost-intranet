import React from "react";
import "@testing-library/jest-dom";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminPage from "../../../features/admin";
import { AuthContext } from "../../../context/authContext";
import apiClient from "../../../shared/api/client";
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
    resetAuthUnauthorizedLock: jest.fn(),
  };
});

const renderAdmin = (user = { _id: "admin-1", name: "Admin Alice", positions: ["admin"] }) => {
  return render(
    <AuthContext.Provider value={{ user, loading: false }}>
      <MemoryRouter initialEntries={["/admin"]}>
        <AdminPage />
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

describe("AdminPage - Users Tab & Mobile Responsive Layout", () => {
  const sampleUsers = [
    {
      _id: "u1",
      name: "Alice Admin",
      email: "alice@airost.org",
      positions: ["admin", "lead"],
      photoUrl: "https://example.com/alice.jpg",
      verified: true,
    },
    {
      _id: "u2",
      name: "Bob Pending",
      email: "bob.pending@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/bob.jpg",
      verified: false,
    },
  ];

  beforeEach(() => {
    resetMockData();
    jest.restoreAllMocks();
    apiClient.get.mockReset();
    apiClient.post.mockReset();
    apiClient.get.mockResolvedValue({ data: sampleUsers });
    apiClient.post.mockResolvedValue({ data: { createStatus: "success" } });
  });

  test("renders Users list in both mobile cards and desktop table with verified and unverified states", async () => {
    renderAdmin();

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith("/user/users");
    });

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();
    expect(within(mobileList).getByText("alice@airost.org")).toBeInTheDocument();
    expect(within(mobileList).getByText("admin, lead")).toBeInTheDocument();
    expect(within(mobileList).getByText("Verified")).toBeInTheDocument();
    expect(within(mobileList).getByText("Bob Pending")).toBeInTheDocument();
    expect(within(mobileList).getByText("bob.pending@airost.org")).toBeInTheDocument();
    expect(within(mobileList).getByText("member")).toBeInTheDocument();
    expect(within(mobileList).getAllByRole("button", { name: "Approve" })).toHaveLength(1);

    const desktopTable = screen.getByTestId("users-desktop-table");
    expect(within(desktopTable).getByText("Alice Admin")).toBeInTheDocument();
    expect(within(desktopTable).getByText("alice@airost.org")).toBeInTheDocument();
    expect(within(desktopTable).getByText("admin, lead")).toBeInTheDocument();
    expect(within(desktopTable).getByText("Bob Pending")).toBeInTheDocument();
    expect(within(desktopTable).getByText("bob.pending@airost.org")).toBeInTheDocument();
    expect(within(desktopTable).getAllByRole("button", { name: "Approve" })).toHaveLength(1);
  });

  test("clicking Approve triggers createVerifiedUser and refreshes users", async () => {
    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockResolvedValueOnce({
        data: [
          sampleUsers[0],
          { ...sampleUsers[1], verified: true },
        ],
      });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    const approveBtn = await within(mobileList).findByRole("button", { name: "Approve" });
    fireEvent.click(approveBtn);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/admin/users/verified", {
        name: "Bob Pending",
        email: "bob.pending@airost.org",
        position: "member",
      });
    });

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
    });

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument();
    });
  });

  test("switches between Users and Documentation tabs for admin users", async () => {
    renderAdmin();

    const usersTab = screen.getByTestId("admin-tab-users");
    const docsTab = screen.getByTestId("admin-tab-documentation");

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.queryByTestId("admin-documentation-panel")).not.toBeInTheDocument();

    fireEvent.click(docsTab);
    expect(await screen.findByTestId("admin-documentation-panel")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Users" })).not.toBeInTheDocument();

    fireEvent.click(usersTab);
    expect(await screen.findByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.queryByTestId("admin-documentation-panel")).not.toBeInTheDocument();
  });

  test("renders controlled position select without React <option selected> console warning", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});

    renderAdmin();

    const desktopTable = screen.getByTestId("users-desktop-table");
    expect(await within(desktopTable).findByText("Alice Admin")).toBeInTheDocument();

    const select = document.querySelector("select");
    expect(select).toBeInTheDocument();
    expect(select.value).toBe("");
    fireEvent.change(select, { target: { value: "admin" } });
    expect(select.value).toBe("admin");

    const allMessages = [
      ...errorSpy.mock.calls.flat(),
      ...warnSpy.mock.calls.flat(),
    ].join(" ");
    expect(allMessages).not.toMatch(/selected.*<select>|Use the `defaultValue` or `value` props/i);
  });

  test("renders fallback initials badge without broken img when photoUrl is missing or blank in both views", async () => {
    apiClient.get.mockResolvedValueOnce({
      data: [
        {
          _id: "u-missing",
          name: "Alice Admin",
          email: "alice@airost.org",
          positions: ["admin"],
          verified: true,
        },
        {
          _id: "u-empty",
          name: "Bob Pending",
          email: "bob@airost.org",
          positions: ["member"],
          photoUrl: "   ",
          verified: false,
        },
      ],
    });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    const desktopTable = screen.getByTestId("users-desktop-table");

    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    [mobileList, desktopTable].forEach((container) => {
      expect(container.querySelectorAll("img")).toHaveLength(0);

      const aliceBadge = within(container).getByRole("img", { name: "Alice Admin avatar" });
      expect(aliceBadge).toHaveTextContent("AA");
      expect(aliceBadge).toHaveClass("w-10", "h-10", "rounded-full");

      const bobBadge = within(container).getByRole("img", { name: "Bob Pending avatar" });
      expect(bobBadge).toHaveTextContent("BP");
      expect(bobBadge).toHaveClass("w-10", "h-10", "rounded-full");
    });
  });

  test("switches cleanly from img to fallback initials badge on image error in both mobile and desktop views", async () => {
    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    const desktopTable = screen.getByTestId("users-desktop-table");

    const mobileImg = await within(mobileList).findByRole("img", { name: "Alice Admin avatar" });
    const desktopImg = within(desktopTable).getByRole("img", { name: "Alice Admin avatar" });

    expect(mobileImg.tagName).toBe("IMG");
    expect(mobileImg).toHaveAttribute("src", "https://example.com/alice.jpg");
    expect(mobileImg).toHaveClass("w-10", "h-10", "rounded-full");

    expect(desktopImg.tagName).toBe("IMG");
    expect(desktopImg).toHaveAttribute("src", "https://example.com/alice.jpg");
    expect(desktopImg).toHaveClass("w-10", "h-10", "rounded-full");

    fireEvent.error(mobileImg);
    fireEvent.error(desktopImg);

    [mobileList, desktopTable].forEach((container) => {
      const aliceFallback = within(container).getByRole("img", { name: "Alice Admin avatar" });
      expect(aliceFallback.tagName).not.toBe("IMG");
      expect(aliceFallback).toHaveTextContent("AA");
      expect(aliceFallback).toHaveClass("w-10", "h-10", "rounded-full");

      // Bob still renders his img
      const bobImg = within(container).getByRole("img", { name: "Bob Pending avatar" });
      expect(bobImg.tagName).toBe("IMG");
    });
  });

  test("handles single-word, empty/missing name, and missing email edge cases for fallback initials", async () => {
    apiClient.get.mockResolvedValueOnce({
      data: [
        {
          _id: "u-single",
          name: "Cher",
          email: "cher@airost.org",
          positions: ["member"],
          photoUrl: "",
          verified: true,
        },
        {
          _id: "u-no-name",
          name: "   ",
          email: "zoe@airost.org",
          positions: ["member"],
          verified: true,
        },
        {
          _id: "u-blank-all",
          positions: ["member"],
          verified: true,
        },
      ],
    });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    const desktopTable = screen.getByTestId("users-desktop-table");

    expect(await within(mobileList).findByText("Cher")).toBeInTheDocument();

    [mobileList, desktopTable].forEach((container) => {
      expect(within(container).getByRole("img", { name: "Cher avatar" })).toHaveTextContent("C");
      expect(within(container).getByRole("img", { name: "zoe@airost.org avatar" })).toHaveTextContent("Z");
      expect(within(container).getByRole("img", { name: "User avatar" })).toHaveTextContent("?");
    });
  });
});
