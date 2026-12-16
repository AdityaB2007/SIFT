import { useEffect, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import profileIcon from "../assets/profile-icon.png";
import siftLogo from "../assets/sift_logo.png";
import "./Navbar.css";

// display options for navbar
type SiteNavBool = {
  showAuth?: boolean;
  showMyBoards?: boolean;
  showWelcome?: boolean;
  showProfile?: boolean;
  userName?: string;
  onLogout?: () => void;
};

export function SiteNavbar({
  showAuth = false,
  showMyBoards = false,
  showWelcome = false,
  showProfile = false,
  userName = "USER",
  onLogout,
}: SiteNavBool) {
  // tracks if dropdown is open for the profile
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileContainerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!isProfileOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (
        profileContainerRef.current &&
        !profileContainerRef.current.contains(event.target as Node)
      ) {
        setIsProfileOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isProfileOpen]);

  return (
    <nav className="site-navbar" aria-label="Primary navigation">
      <div className="site-navbar-left">
        <Link to="/mainhome" className="sift_logo" aria-label="SIFT Home">
          <img src={siftLogo} alt="SIFT" />
        </Link>

        {showMyBoards && (
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `site-navbar-link${isActive ? " is-active" : ""}`
            }
          >
            My Boards
          </NavLink>
        )}

        {showWelcome && (
          <span className="site-navbar-welcome" title={`Welcome, ${userName}`}>
            Welcome, {userName}
          </span>
        )}
      </div>

      <div className="site-navbar-right">
        {showAuth && (
          <>
            <NavLink
              to="/login"
              className={({ isActive }) =>
                `site-navbar-link${isActive ? " is-active" : ""}`
              }
            >
              Log In
            </NavLink>

            <NavLink
              to="/register"
              className={({ isActive }) =>
                `site-navbar-link site-navbar-cta${isActive ? " is-active" : ""}`
              }
            >
              Register
            </NavLink>
          </>
        )}

        {showProfile && (
          <section className="home-profile-container" ref={profileContainerRef}>
            <button
              type="button"
              className="profile-button"
              onClick={() => setIsProfileOpen((prev) => !prev)}
              aria-label="Profile menu"
              aria-haspopup="menu"
              aria-expanded={isProfileOpen}
            >
              <img
                src={profileIcon}
                alt=""
                className="home-profile-icon"
              />
            </button>

            {isProfileOpen && (
              <div className="settings-dropdown profile-dropdown" role="menu">
                <div className="profile-menu-header">
                  <span className="profile-menu-label">Signed in as</span>
                  <strong className="profile-menu-username">{userName}</strong>
                </div>
                <Link
                  className="profile-menu-option"
                  role="menuitem"
                  to="/settings"
                  onClick={() => setIsProfileOpen(false)}
                >
                  Settings
                </Link>
                <button
                  type="button"
                  className="profile-menu-option"
                  role="menuitem"
                  onClick={() => {
                    setIsProfileOpen(false);
                    onLogout?.();
                  }}
                >
                  Log Out
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </nav>
  );
}