import { useEffect, useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { FiMenu } from "react-icons/fi";
import Sidepanel from "./Sidepanel/Sidepanel";
import "./Layout.css";
import useAuth from "../../hooks/useAuth";

const Layout = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) {
      setIsMobileMenuOpen(false);
    }
  }, [user]);

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsMobileMenuOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  return (
    <main className="App">
      {/* Show mobile header and Sidepanel if user logged in */}
      {user ? (
        <>
          <header className="mobile-header md:hidden">
            <button
              type="button"
              className="mobile-menu-button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label="Open navigation menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              <FiMenu size={22} aria-hidden="true" />
            </button>
            <Link
              to="/"
              className="mobile-header-logo"
              onClick={closeMobileMenu}
            >
              <img src="/airost-icon.jpg" alt="Airost logo" />
            </Link>
          </header>
          <Sidepanel isOpen={isMobileMenuOpen} onClose={closeMobileMenu} />
        </>
      ) : null}
      <div className={`outlet${user ? " outlet--with-mobile-header" : ""}`}>
        <Outlet />
      </div>
    </main>
  );
};

export default Layout;
