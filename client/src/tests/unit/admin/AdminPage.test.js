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
});
