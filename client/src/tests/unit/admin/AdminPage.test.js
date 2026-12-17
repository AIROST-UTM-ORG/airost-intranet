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

  afterEach(() => {
    jest.restoreAllMocks();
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

  test("successful verified user creation refreshes users list, clears inputs, and closes modal", async () => {
    const newUser = {
      _id: "u3",
      name: "Charlie New",
      email: "charlie@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/charlie.jpg",
      verified: true,
    };

    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockResolvedValueOnce({ data: [...sampleUsers, newUser] });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.showModal = jest.fn();
    modal.close = jest.fn();

    fireEvent.click(screen.getByRole("button", { name: "Create verified user" }));
    expect(modal.showModal).toHaveBeenCalledTimes(1);

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Charlie New" } });
    fireEvent.change(emailInput, { target: { value: "charlie@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/admin/users/verified", {
        name: "Charlie New",
        email: "charlie@airost.org",
        position: "member",
      });
    });

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");

    expect(await within(mobileList).findByText("Charlie New")).toBeInTheDocument();
    const desktopTable = screen.getByTestId("users-desktop-table");
    expect(within(desktopTable).getByText("Charlie New")).toBeInTheDocument();
  });

  test("non-success verified user creation keeps modal open, retains inputs, and does not refresh users", async () => {
    apiClient.post.mockResolvedValueOnce({ data: { createStatus: "error" } });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Diana Pending" } });
    fireEvent.change(emailInput, { target: { value: "diana@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "admin" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/admin/users/verified", {
        name: "Diana Pending",
        email: "diana@airost.org",
        position: "admin",
      });
    });

    expect(modal.close).not.toHaveBeenCalled();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("Diana Pending");
    expect(emailInput.value).toBe("diana@airost.org");
    expect(positionSelect.value).toBe("admin");
  });

  test("failed verified user creation logs error, keeps modal open, retains inputs, and does not refresh users", async () => {
    const error = new Error("Network failure");
    apiClient.post.mockRejectedValueOnce(error);
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Evan Error" } });
    fireEvent.change(emailInput, { target: { value: "evan@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith("Error creating verified user:", error);
    });

    expect(modal.close).not.toHaveBeenCalled();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("Evan Error");
    expect(emailInput.value).toBe("evan@airost.org");
    expect(positionSelect.value).toBe("member");
  });

  test("renders users and approves member with canonical { success, data } envelopes", async () => {
    const updatedUsers = [
      sampleUsers[0],
      { ...sampleUsers[1], verified: true },
    ];

    apiClient.get
      .mockResolvedValueOnce({
        data: { success: true, data: sampleUsers, meta: { total: 2 } },
      })
      .mockResolvedValueOnce({
        data: { success: true, data: updatedUsers, meta: { total: 2 } },
      });

    apiClient.post.mockResolvedValueOnce({
      data: { success: true, data: { createStatus: "success" } },
    });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Bob Pending")).toBeInTheDocument();

    fireEvent.click(within(mobileList).getByRole("button", { name: "Approve" }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/admin/users/verified", {
        name: "Bob Pending",
        email: "bob.pending@airost.org",
        position: "member",
      });
      expect(apiClient.get).toHaveBeenCalledTimes(2);
    });
  });

  test("unwraps canonical /api/admin envelope on verified user creation", async () => {
    const newUser = {
      _id: "u4",
      name: "Frank Envelope",
      email: "frank@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/frank.jpg",
      verified: true,
    };

    apiClient.post.mockResolvedValueOnce({
      data: { success: true, data: { createStatus: "success" } },
    });
    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockResolvedValueOnce({ data: [...sampleUsers, newUser] });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Frank Envelope" } });
    fireEvent.change(emailInput, { target: { value: "frank@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");
    expect(await within(mobileList).findByText("Frank Envelope")).toBeInTheDocument();
  });

  test("waits for user-list refresh to finish before clearing inputs and closing modal", async () => {
    const newUser = {
      _id: "u5",
      name: "Grace Awaited",
      email: "grace@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/grace.jpg",
      verified: true,
    };

    let resolveRefresh;
    const refreshPromise = new Promise((resolve) => {
      resolveRefresh = resolve;
    });

    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockReturnValueOnce(refreshPromise);

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Grace Awaited" } });
    fireEvent.change(emailInput, { target: { value: "grace@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
    });

    expect(modal.close).not.toHaveBeenCalled();
    expect(nameInput.value).toBe("Grace Awaited");

    resolveRefresh({ data: [...sampleUsers, newUser] });

    await waitFor(() => {
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");
    expect(await within(mobileList).findByText("Grace Awaited")).toBeInTheDocument();
  });

  test("still clears inputs and closes modal if user-list refresh fails after creation succeeds", async () => {
    const refreshError = new Error("Refresh failed");
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});

    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockRejectedValueOnce(refreshError);

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Hank RefreshFail" } });
    fireEvent.change(emailInput, { target: { value: "hank@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(logSpy).toHaveBeenCalledWith(refreshError);
    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");
  });

  test("renders fallback avatar icon without broken img when photoUrl is missing or blank in both views", async () => {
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

      const aliceFallback = within(container).getByRole("img", { name: "Alice Admin avatar" });
      expect(aliceFallback.tagName.toLowerCase()).toBe("svg");
      expect(aliceFallback).toHaveClass("w-10", "h-10", "rounded-full");

      const bobFallback = within(container).getByRole("img", { name: "Bob Pending avatar" });
      expect(bobFallback.tagName.toLowerCase()).toBe("svg");
      expect(bobFallback).toHaveClass("w-10", "h-10", "rounded-full");
    });
  });

  test("switches cleanly from img to fallback avatar icon on image error in both mobile and desktop views", async () => {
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
      expect(aliceFallback.tagName.toLowerCase()).toBe("svg");
      expect(aliceFallback).toHaveClass("w-10", "h-10", "rounded-full");

      // Bob still renders his img
      const bobImg = within(container).getByRole("img", { name: "Bob Pending avatar" });
      expect(bobImg.tagName).toBe("IMG");
    });
  });

  test("handles missing name and email gracefully in fallback avatar aria-label", async () => {
    apiClient.get.mockResolvedValueOnce({
      data: [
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

    expect(await within(mobileList).findByText("zoe@airost.org")).toBeInTheDocument();

    [mobileList, desktopTable].forEach((container) => {
      const zoeFallback = within(container).getByRole("img", { name: "zoe@airost.org avatar" });
      expect(zoeFallback.tagName.toLowerCase()).toBe("svg");

      const userFallback = within(container).getByRole("img", { name: "User avatar" });
      expect(userFallback.tagName.toLowerCase()).toBe("svg");
    });
  });

  test("successful verified user creation refreshes users list, clears inputs, and closes modal", async () => {
    const newUser = {
      _id: "u3",
      name: "Charlie New",
      email: "charlie@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/charlie.jpg",
      verified: true,
    };

    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockResolvedValueOnce({ data: [...sampleUsers, newUser] });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.showModal = jest.fn();
    modal.close = jest.fn();

    fireEvent.click(screen.getByRole("button", { name: "Create verified user" }));
    expect(modal.showModal).toHaveBeenCalledTimes(1);

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Charlie New" } });
    fireEvent.change(emailInput, { target: { value: "charlie@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/admin/users/verified", {
        name: "Charlie New",
        email: "charlie@airost.org",
        position: "member",
      });
    });

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");

    expect(await within(mobileList).findByText("Charlie New")).toBeInTheDocument();
    const desktopTable = screen.getByTestId("users-desktop-table");
    expect(within(desktopTable).getByText("Charlie New")).toBeInTheDocument();
  });

  test("non-success verified user creation keeps modal open, retains inputs, and does not refresh users", async () => {
    apiClient.post.mockResolvedValueOnce({ data: { createStatus: "error" } });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Diana Pending" } });
    fireEvent.change(emailInput, { target: { value: "diana@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "admin" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith("/admin/users/verified", {
        name: "Diana Pending",
        email: "diana@airost.org",
        position: "admin",
      });
    });

    expect(modal.close).not.toHaveBeenCalled();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("Diana Pending");
    expect(emailInput.value).toBe("diana@airost.org");
    expect(positionSelect.value).toBe("admin");
  });

  test("failed verified user creation logs error, keeps modal open, retains inputs, and does not refresh users", async () => {
    const error = new Error("Network failure");
    apiClient.post.mockRejectedValueOnce(error);
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Evan Error" } });
    fireEvent.change(emailInput, { target: { value: "evan@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(errorSpy).toHaveBeenCalledWith("Error creating verified user:", error);
    });

    expect(modal.close).not.toHaveBeenCalled();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("Evan Error");
    expect(emailInput.value).toBe("evan@airost.org");
    expect(positionSelect.value).toBe("member");
  });

  test("unwraps canonical /api/admin envelope on verified user creation", async () => {
    const newUser = {
      _id: "u4",
      name: "Frank Envelope",
      email: "frank@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/frank.jpg",
      verified: true,
    };

    apiClient.post.mockResolvedValueOnce({
      data: { success: true, data: { createStatus: "success" } },
    });
    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockResolvedValueOnce({ data: [...sampleUsers, newUser] });

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Frank Envelope" } });
    fireEvent.change(emailInput, { target: { value: "frank@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");
    expect(await within(mobileList).findByText("Frank Envelope")).toBeInTheDocument();
  });

  test("waits for user-list refresh to finish before clearing inputs and closing modal", async () => {
    const newUser = {
      _id: "u5",
      name: "Grace Awaited",
      email: "grace@airost.org",
      positions: ["member"],
      photoUrl: "https://example.com/grace.jpg",
      verified: true,
    };

    let resolveRefresh;
    const refreshPromise = new Promise((resolve) => {
      resolveRefresh = resolve;
    });

    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockReturnValueOnce(refreshPromise);

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Grace Awaited" } });
    fireEvent.change(emailInput, { target: { value: "grace@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
    });

    expect(modal.close).not.toHaveBeenCalled();
    expect(nameInput.value).toBe("Grace Awaited");

    resolveRefresh({ data: [...sampleUsers, newUser] });

    await waitFor(() => {
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");
    expect(await within(mobileList).findByText("Grace Awaited")).toBeInTheDocument();
  });

  test("still clears inputs and closes modal if user-list refresh fails after creation succeeds", async () => {
    const refreshError = new Error("Refresh failed");
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});

    apiClient.get
      .mockResolvedValueOnce({ data: sampleUsers })
      .mockRejectedValueOnce(refreshError);

    renderAdmin();

    const mobileList = screen.getByTestId("users-mobile-list");
    expect(await within(mobileList).findByText("Alice Admin")).toBeInTheDocument();

    const modal = document.getElementById("add-user-modal");
    modal.close = jest.fn();

    const nameInput = screen.getByPlaceholderText("Name");
    const emailInput = screen.getByPlaceholderText("Email");
    const positionSelect = screen.getByLabelText("Position");

    fireEvent.change(nameInput, { target: { value: "Hank RefreshFail" } });
    fireEvent.change(emailInput, { target: { value: "hank@airost.org" } });
    fireEvent.change(positionSelect, { target: { value: "member" } });

    fireEvent.submit(document.getElementById("userForm"));

    await waitFor(() => {
      expect(modal.close).toHaveBeenCalledTimes(1);
    });

    expect(logSpy).toHaveBeenCalledWith(refreshError);
    expect(nameInput.value).toBe("");
    expect(emailInput.value).toBe("");
    expect(positionSelect.value).toBe("");
  });
});
