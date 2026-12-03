import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Google from "../../assets/google-icon.png";
import "./Login.css";

const getGoogleAuthUrl = () => {
  if (process.env.NODE_ENV !== "development") {
    return "/auth/google";
  }

  const configuredApiUrl = process.env.REACT_APP_API_URL;
  const backendOrigin = configuredApiUrl
    ? new URL(configuredApiUrl, window.location.origin).origin
    : `${window.location.protocol}//${window.location.hostname}:4000`;

  return `${backendOrigin}/auth/google`;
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
