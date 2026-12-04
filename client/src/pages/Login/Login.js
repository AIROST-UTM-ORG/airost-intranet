import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Google from "../../assets/google-icon.png";
import "./Login.css";

const getGoogleAuthUrl = () => {
  if (process.env.NODE_ENV !== "development") {
    return "/auth/google";
  }

  const defaultOrigin = `${window.location.protocol}//${window.location.hostname}:4000`;
  const configuredApiUrl = process.env.REACT_APP_API_URL?.trim();
  if (configuredApiUrl) {
    try {
      const parsed = new URL(configuredApiUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return `${parsed.origin}/auth/google`;
      }
    } catch {
      // Fall back to default local backend origin for relative or invalid URLs.
    }
  }

  return `${defaultOrigin}/auth/google`;
};

const Login = ({ getPath }) => {
  const location = useLocation();
  const from = location.state?.from?.pathname || "/";

  useEffect(() => {
    if (typeof getPath === "function") {
      getPath(from);
    }
  }, [from, getPath]);

  return (
    <div className="loginPage">
      <a className="loginBtn google" href={getGoogleAuthUrl()}>
        <img src={Google} alt="" />
        Login with Google
      </a>
    </div>
  );
};

export default Login;
