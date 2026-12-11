import { useState, useEffect } from "react";
import "../styles/Admin.css";
import { FaCheck } from "react-icons/fa6";
import { fetchUsers, createVerifiedUser } from "features/members/services";
import useAuth from "../../../hooks/useAuth";
import AdminDocumentationPanel from "features/documentation/admin";

const getInitials = (name, email) => {
  const trimmedName = typeof name === "string" ? name.trim() : "";
  if (trimmedName) {
    const words = trimmedName.split(/\s+/);
    if (words.length >= 2) {
      return `${words[0].charAt(0)}${words[words.length - 1].charAt(0)}`.toUpperCase();
    }
    return words[0].charAt(0).toUpperCase();
  }

  const trimmedEmail = typeof email === "string" ? email.trim() : "";
  if (trimmedEmail) {
    return trimmedEmail.charAt(0).toUpperCase();
  }

  return "?";
};

const UserAvatar = ({ photoUrl, name, email }) => {
  const [imgError, setImgError] = useState(false);
  const trimmedPhotoUrl = typeof photoUrl === "string" ? photoUrl.trim() : "";

  useEffect(() => {
    setImgError(false);
  }, [photoUrl]);

  const displayName =
    (typeof name === "string" && name.trim()) ||
    (typeof email === "string" && email.trim()) ||
    "User";
  const label = `${displayName} avatar`;

  if (trimmedPhotoUrl && !imgError) {
    return (
      <img
        src={trimmedPhotoUrl}
        alt={label}
        onError={() => setImgError(true)}
        className="w-10 h-10 rounded-full object-cover flex-shrink-0"
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={label}
      className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-indigo-100 text-indigo-700 font-semibold text-sm select-none"
    >
      {getInitials(name, email)}
    </div>
  );
};

const AdminPage = () => {
  const { user: currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState("users");
  const isAdmin = Boolean(
    currentUser &&
      currentUser.positions &&
      (Array.isArray(currentUser.positions)
        ? currentUser.positions.some(
            (p) => typeof p === "string" && p.toLowerCase().includes("admin")
          )
        : typeof currentUser.positions === "string" &&
          currentUser.positions.toLowerCase().includes("admin"))
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [position, setPosition] = useState("");
  const [users, setUsers] = useState([]);

  useEffect(() => {
    getUsers();
  }, []);

  const getUsers = async () => {
    try {
      const userList = await fetchUsers();
      setUsers(Array.isArray(userList) ? userList : []);
    } catch (err) {
      console.log(err);
    }
  };

  const approveUser = async (user) => {
    try {
      const result = await createVerifiedUser({
        name: user.name,
        email: user.email,
        position: "member",
      });

      if (result?.createStatus === "success") {
        // Refresh the user list to show updated status
        getUsers();
      }
    } catch (error) {
      console.error("Error approving user:", error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      const result = await createVerifiedUser({
        name: name,
        email: email,
        position: position,
      });

      if (result?.createStatus === "success") {
        await getUsers();
        setName("");
        setEmail("");
        setPosition("");
        document.getElementById("add-user-modal")?.close?.();
      }
    } catch (error) {
      console.error("Error creating verified user:", error);
    }
  };

  return (
    <div className="w-full max-w-full min-w-0 px-4 sm:px-6 pb-8 overflow-x-hidden">
      {isAdmin && (
        <div
          className="flex border-b border-gray-200 pt-2 sm:pt-4 gap-2 sm:gap-4 overflow-x-auto"
          data-testid="admin-tabs"
        >
          <button
            type="button"
            className={`min-h-[44px] px-4 flex items-center whitespace-nowrap text-sm font-medium border-b-2 transition-colors ${
              activeTab === "users"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
            onClick={() => setActiveTab("users")}
            data-testid="admin-tab-users"
          >
            Users
          </button>
          <button
            type="button"
            className={`min-h-[44px] px-4 flex items-center whitespace-nowrap text-sm font-medium border-b-2 transition-colors ${
              activeTab === "documentation"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
            onClick={() => setActiveTab("documentation")}
            data-testid="admin-tab-documentation"
          >
            Documentation
          </button>
        </div>
      )}

      {activeTab === "documentation" && isAdmin ? (
        <AdminDocumentationPanel />
      ) : (
        <div className="w-full min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4">
            <h1 className="font-bold text-2xl sm:text-3xl">Users</h1>
            <button
              type="button"
              className="btn btn-primary min-h-[44px] w-full sm:w-auto"
              onClick={() => document.getElementById("add-user-modal").showModal()}
            >
              Create verified user
            </button>
          </div>

          <dialog id="add-user-modal" className="modal">
            <div className="modal-box flex flex-col">
              <h1 className="font-bold">Add New Users</h1>
              <form className="form" id="userForm" onSubmit={handleSubmit}>
                <div className="subtitle">Enter info for verified users</div>
                <input
                  id="name"
                  className="form-control input input-bordered w-full min-h-[44px] my-2"
                  required
                  type="text"
                  placeholder="Name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                  }}
                />
                <input
                  id="email"
                  className="form-control input input-bordered w-full min-h-[44px] my-2"
                  required
                  type="text"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                  }}
                />
                <select
                  aria-label="Position"
                  className={`select select-bordered w-full min-h-[44px] my-2 bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 ${
                    position === "" ? "text-gray-500" : "text-gray-900"
                  }`}
                  value={position}
                  onChange={(e) => {
                    setPosition(e.target.value);
                  }}
                >
                  <option value="" disabled>
                    Select position
                  </option>
                  <option value="member" className="text-gray-900">
                    Member
                  </option>
                  <option value="admin" className="text-gray-900">
                    Admin
                  </option>
                </select>
              </form>
              <button
                type="submit"
                form="userForm"
                className="btn btn-neutral min-h-[44px] my-2"
              >
                Create
              </button>
            </div>
            <form method="dialog" className="modal-backdrop">
              <button>close</button>
            </form>
          </dialog>

          {/* Mobile User Cards (< 768px) */}
          <div className="md:hidden space-y-3" data-testid="users-mobile-list">
            {users.map((user, index) => (
              <div
                key={user._id || user.email || index}
                className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm flex flex-col gap-3 min-w-0"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <UserAvatar
                    photoUrl={user.photoUrl}
                    name={user.name}
                    email={user.email}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-gray-900 truncate">
                        {user.name}
                      </p>
                      {user.verified && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success flex-shrink-0">
                          <FaCheck className="text-success" aria-hidden="true" />
                          Verified
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 break-all">{user.email}</p>
                    {user.positions?.length > 0 && (
                      <p className="text-xs text-gray-500 mt-1">
                        {user.positions.join(", ")}
                      </p>
                    )}
                  </div>
                </div>
                {!user.verified && (
                  <button
                    type="button"
                    className="btn btn-sm btn-success w-full min-h-[44px] text-white"
                    onClick={() => approveUser(user)}
                  >
                    Approve
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Desktop Users Table (>= 768px) */}
          <div className="hidden md:block overflow-x-auto" data-testid="users-desktop-table">
            <table className="table table-zebra w-full">
              <thead>
                <tr>
                  <th></th>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Position</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user, index) => {
                  return (
                    <tr key={user._id || user.email || index}>
                      <td>
                        <UserAvatar
                          photoUrl={user.photoUrl}
                          name={user.name}
                          email={user.email}
                        />
                      </td>
                      <td>{user.name}</td>
                      <td>{user.email}</td>
                      <td>{user.positions?.join(", ")}</td>
                      <td className="text-center">
                        <div className="flex items-center justify-center h-full w-full">
                          {user.verified ? (
                            <FaCheck className="text-success" aria-label="Verified" />
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-success w-full text-white"
                              onClick={() => approveUser(user)}
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
