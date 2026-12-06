import React, { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import * as aiicon from "react-icons/ai";
import { IconContext } from "react-icons";
import { FiUser, FiX } from "react-icons/fi";
import "./Sidepanel.css";
import { Sidebar } from "./Sidebar";
import useAuth from "../../../hooks/useAuth";
import Modal from "../../../shared/components/Dialog/Modal";

const MOBILE_BREAKPOINT_QUERY = "(max-width: 767px)";

const getIsMobileViewport = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches
    : false;

function Sidepanel({ isOpen = false, onClose }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [isMobileViewport, setIsMobileViewport] = useState(getIsMobileViewport);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }

    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const handleViewportChange = (event) => {
      setIsMobileViewport(event.matches);
    };

    setIsMobileViewport(mediaQuery.matches);

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleViewportChange);
      return () => mediaQuery.removeEventListener("change", handleViewportChange);
    }

    mediaQuery.addListener(handleViewportChange);
    return () => mediaQuery.removeListener(handleViewportChange);
  }, []);

  const isDrawerHidden = isMobileViewport && !isOpen;

  const handleNavClick = () => {
    if (onClose) {
      onClose();
    }
  };

  const handleOpenLogoutModal = () => {
    setIsLogoutModalOpen(true);
  };

  const handleCancelLogout = () => {
    setIsLogoutModalOpen(false);
  };

  const handleConfirmLogout = () => {
    setIsLogoutModalOpen(false);
    if (onClose) {
      onClose();
    }
    if (logout) {
      logout();
    }
  };

  const isAdmin =
    user?.positions &&
    (Array.isArray(user.positions) ? user.positions.includes("admin") : user.positions === "admin");

  return (
    <>
      {isOpen ? (
        <div
          className="side-backdrop md:hidden"
          data-testid="mobile-nav-backdrop"
          aria-hidden="true"
          onClick={handleNavClick}
        />
      ) : null}
      <IconContext.Provider value={{ color: "#fff", size: "18px" }}>
        <aside
          id="mobile-nav-drawer"
          className={`side-menu active${isOpen ? " mobile-open" : ""}`}
          aria-label="Primary navigation"
          aria-hidden={isDrawerHidden || undefined}
          inert={isDrawerHidden}
        >
          <ul className="side-menu-items">
            <li className="side-logo">
              <img src="/airost-icon.jpg" alt="Airost logo" />
              <button
                type="button"
                className="side-close-button md:hidden"
                onClick={handleNavClick}
                aria-label="Close navigation menu"
              >
                <FiX size={20} aria-hidden="true" />
              </button>
            </li>
            {Sidebar.map((item, index) => {
              const isActive =
                item.path === "/"
                  ? location.pathname === "/"
                  : location.pathname.startsWith(item.path);
              return (
                !item.hideNavItem && (
                  <li key={index} className={item.cName}>
                    <Link
                      to={item.path}
                      className={isActive ? "active" : ""}
                      onClick={handleNavClick}
                    >
                      {item.icon}
                      <span>{item.title}</span>
                    </Link>
                  </li>
                )
              );
            })}

            {/* Show admin menu item if user is admin */}
            {isAdmin ? (
              <li className="side-text">
                <Link
                  to="/admin"
                  className={location.pathname.startsWith("/admin") ? "active" : ""}
                  onClick={handleNavClick}
                >
                  <aiicon.AiFillSetting />
                  <span>Admin</span>
                </Link>
              </li>
            ) : null}

            {/* Show documentation nav */}
            <li className="side-text">
              <Link
                to="/doc"
                className={
                  location.pathname === "/doc" || location.pathname.startsWith("/doc/")
                    ? "active"
                    : ""
                }
                onClick={handleNavClick}
              >
                <aiicon.AiOutlineFileText />
                <span>Documentation</span>
              </Link>
            </li>

            <li className="side-profile">
              <NavLink
                to="/profile"
                className={({ isActive }) => (isActive ? "active" : "")}
                onClick={handleNavClick}
              >
                {user?.photoUrl ? (
                  <img src={user.photoUrl} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <span className="side-profile-placeholder"><FiUser aria-hidden="true" /></span>
                )}
                <span className="side-profile-copy">
                  <strong>{user?.name || "Airost member"}</strong>
                  <small>{user?.email || ""}</small>
                </span>
              </NavLink>
              <button
                type="button"
                className="side-logout-button"
                onClick={handleOpenLogoutModal}
                aria-label="Log out"
                title="Log out"
              >
                <aiicon.AiOutlineLogout size={18} color="currentColor" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </aside>
      </IconContext.Provider>
      <Modal
        isOpen={isLogoutModalOpen}
        onClose={handleCancelLogout}
        title="Log out?"
        description="You will be signed out of Airost Intranet and returned to the login screen."
        size="sm"
        dataTestId="logout-confirm-modal"
        footer={
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleCancelLogout}>
              Cancel
            </button>
            <button type="button" className="btn btn-error btn-sm" onClick={handleConfirmLogout}>
              Log out
            </button>
          </>
        }
      />
    </>
  );
}

export default Sidepanel;
