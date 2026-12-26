import "./Dashboard.css";
import useAuth from "../../hooks/useAuth";
import { useState, useEffect } from "react";
import apiClient from "../../shared/api/client";
import Modal from "../../shared/components/Dialog/Modal";

const getNonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0 ? value.trim() : null;

const unwrapUserResponse = (payload) => {
  if (
    payload &&
    typeof payload === "object" &&
    !Array.isArray(payload) &&
    "success" in payload
  ) {
    if (payload.success !== true) {
      const errorMessage =
        getNonEmptyString(
          typeof payload.error === "string" ? payload.error : payload.error?.message
        ) ||
        getNonEmptyString(payload.message) ||
        "Failed to update profile.";
      throw new Error(errorMessage);
    }
    return payload.data;
  }
  return payload;
};

const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  const nestedError =
    typeof data?.error === "string" ? data.error : data?.error?.message;

  return (
    getNonEmptyString(error?.normalizedMessage) ||
    getNonEmptyString(data?.message) ||
    getNonEmptyString(nestedError) ||
    getNonEmptyString(error?.message) ||
    fallback
  );
};

function Dashboard() {
  const { user, setUser } = useAuth();

  const [description, setDescription] = useState(user?.description || "");
  const [year, setYear] = useState(user?.year || "");
  const [course, setCourse] = useState(user?.course || "");
  const [instagramUrl, setInstagramUrl] = useState(user?.instagramUrl || "");
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const [profile, setProfile] = useState({
    description: user?.description || "",
    year: user?.year || "",
    course: user?.course || "",
    instagramUrl: user?.instagramUrl || "",
  });

  useEffect(() => {
    if (user) {
      setDescription(user.description || "");
      setYear(user.year || "");
      setCourse(user.course || "");
      setInstagramUrl(user.instagramUrl || "");
      setProfile({
        description: user.description || "",
        year: user.year || "",
        course: user.course || "",
        instagramUrl: user.instagramUrl || "",
      });
    }
  }, [user]);

  const openModal = () => {
    setDescription(profile.description || "");
    setYear(profile.year || "");
    setCourse(profile.course || "");
    setInstagramUrl(profile.instagramUrl || "");
    setErrorMessage("");
    setIsEditModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsEditModalOpen(false);
    setDescription(profile.description || "");
    setYear(profile.year || "");
    setCourse(profile.course || "");
    setInstagramUrl(profile.instagramUrl || "");
    setErrorMessage("");
  };

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) {
      e.preventDefault();
    }
    const userId = user?._id || user?.id;
    if (!userId) {
      setErrorMessage("User identifier is missing. Please refresh and try again.");
      return;
    }

    setIsUpdating(true);
    setErrorMessage("");

    try {
      const response = await apiClient.patch(
        `/user/${userId}`,
        {
          description,
          year,
          course,
          instagramUrl,
        }
      );

      if (response.status === 200) {
        const updated = unwrapUserResponse(response.data);
        const updatedUser =
          updated && typeof updated === "object" && !Array.isArray(updated)
            ? updated
            : null;
        const newProfile = {
          description: updatedUser?.description ?? description,
          year: updatedUser?.year ?? year,
          course: updatedUser?.course ?? course,
          instagramUrl: updatedUser?.instagramUrl ?? instagramUrl,
        };
        setProfile(newProfile);
        if (setUser && updatedUser) {
          setUser((prev) => ({
            ...prev,
            ...updatedUser,
          }));
        }
        setIsEditModalOpen(false);
      }
    } catch (err) {
      console.error("Error updating user profile:", err);
      setErrorMessage(getErrorMessage(err, "Failed to update profile."));
    } finally {
      setIsUpdating(false);
    }
  };
  return (
    <div className="dashboard">
      <div className="header-container">
        <div className="background">
          <img src="profile_bg.png" alt="Profile background" />
        </div>
        <div className="profile-section">
          <img
            src={user?.photoUrl}
            alt="Profile"
            className="profile-pic"
            referrerPolicy="no-referrer"
          />
          <div className="about-section">
            <div className="name">{user?.name}</div>
            <div className="about-header">
              <div className="left-section">
                <div className="profile-description">{profile.description}</div>
                <div className="year-course">
                  {(profile.year || "") + " year " + (profile.course || "") + " student"}
                </div>
              </div>
              <div className="right-section">
                <div className="profile-instagram">Instagram: {profile.instagramUrl}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="main-container">
        <div className="main">
          <div className="information"></div>
          <div className="events"></div>
        </div>
      </div>
      <div className="buttons-container">
        <div className="buttons">
          <button className="btn btn-primary" type="button" onClick={openModal}>
            Edit Profile
          </button>
          <button className=""></button>
          <button className=""></button>
        </div>
      </div>
      <Modal
        isOpen={isEditModalOpen}
        onClose={handleCloseModal}
        title="Profile Info"
      >
        <form className="form grid grid-cols-1 gap-2 mt-2" id="userForm" onSubmit={handleSubmit}>
          {errorMessage && (
            <div className="alert alert-error text-sm py-2">
              <span>{errorMessage}</span>
            </div>
          )}
          <label className="w-full max-w-xs">
            <div className="label">
              <span className="label-text">Description</span>
            </div>
            <input
              id="profile-description"
              className="input input-bordered w-full max-w-xs"
              type="text"
              placeholder={profile.description || "Description"}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
              }}
            />
          </label>
          <label className="w-full max-w-xs">
            <div className="label">
              <span className="label-text">Year</span>
            </div>
            <input
              id="profile-year"
              className="input input-bordered w-full max-w-xs"
              type="text"
              placeholder={profile.year || "Year"}
              value={year}
              onChange={(e) => {
                setYear(e.target.value);
              }}
            />
          </label>
          <label className="w-full max-w-xs">
            <div className="label">
              <span className="label-text">Course</span>
            </div>
            <input
              id="profile-course"
              className="input input-bordered w-full max-w-xs"
              type="text"
              placeholder={profile.course || "Course"}
              value={course}
              onChange={(e) => {
                setCourse(e.target.value);
              }}
            />
          </label>
          <label className="w-full max-w-xs">
            <div className="label">
              <span className="label-text">Instagram</span>
            </div>
            <input
              id="profile-instagram"
              className="input input-bordered w-full max-w-xs"
              type="text"
              placeholder={profile.instagramUrl || "Instagram"}
              value={instagramUrl}
              onChange={(e) => {
                setInstagramUrl(e.target.value);
              }}
            />
          </label>
          <div className="modal-action">
            <button type="submit" disabled={isUpdating} className="btn btn-neutral">
              {isUpdating ? "Updating..." : "Update"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default Dashboard;
