import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Google from "../../assets/google-icon.png";

const AIROST_ACCENT_SEGMENTS = [
  { name: "blue", className: "bg-[#12affe]" },
  { name: "purple", className: "bg-[#9812ff]" },
  { name: "magenta", className: "bg-[#e20e72]" },
  { name: "orange", className: "bg-[#ff9213]" },
  { name: "green", className: "bg-[#4aec29]" },
];

const AUTH_ERROR_MESSAGES = {
  auth_failed: "Google sign-in failed. Please try again with your club account.",
  unauthorized: "Your account is not authorized to access Airost Intranet.",
  access_denied: "Google sign-in was cancelled. Please try again to continue.",
};

const DEFAULT_AUTH_ERROR_MESSAGE =
  "Sign-in could not be completed. Please try again with your club Google account.";

export const getGoogleAuthUrl = () => {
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

const getAuthErrorMessage = (location) => {
  const stateError =
    typeof location.state?.error === "string" ? location.state.error.trim() : "";
  if (stateError) {
    return stateError;
  }

  const params = new URLSearchParams(location.search);
  const queryError = params.get("error")?.trim().toLowerCase();
  if (!queryError) {
    return "";
  }

  return AUTH_ERROR_MESSAGES[queryError] || DEFAULT_AUTH_ERROR_MESSAGE;
};

const Login = ({ getPath }) => {
  const location = useLocation();
  const from = location.state?.from?.pathname || "/";
  const errorMessage = getAuthErrorMessage(location);

  useEffect(() => {
    if (typeof getPath === "function") {
      getPath(from);
    }
  }, [from, getPath]);

  return (
    <section
      aria-labelledby="login-heading"
      className="min-h-screen w-full bg-[#f7f8fd] flex items-center justify-center px-4 py-8"
    >
      <div className="w-full max-w-[460px] bg-white border border-[#dfe3f0] rounded-2xl overflow-hidden">
        <div className="bg-black h-[140px] w-full flex items-center justify-center">
          <img
            src="/airost-icon.jpg"
            alt="Airost logo"
            className="w-[140px] h-[140px] object-contain"
          />
        </div>

        <div
          className="h-1 w-full flex"
          data-testid="airost-accent-bar"
          aria-hidden="true"
        >
          {AIROST_ACCENT_SEGMENTS.map((segment) => (
            <span
              key={segment.name}
              data-testid={`accent-segment-${segment.name}`}
              className={`flex-1 ${segment.className}`}
            />
          ))}
        </div>

        <div className="flex flex-col items-center px-5 pt-6 pb-12 sm:px-6 sm:pt-[26px] sm:pb-[72px]">
          <h1
            id="login-heading"
            className="text-[30px] font-semibold leading-[1.2] text-[#202743] text-center"
          >
            Airost Intranet
          </h1>

          <p className="mt-[10px] text-base font-normal text-[#59647a] text-center">
            Sign in with your club Google account.
          </p>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-6 w-full max-w-[332px] rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 text-center"
            >
              {errorMessage}
            </div>
          ) : null}

          <a
            href={getGoogleAuthUrl()}
            className={`${
              errorMessage ? "mt-6" : "mt-12"
            } w-full max-w-[332px] h-[54px] px-4 bg-white border border-[#b8c7e6] rounded-[10px] inline-flex items-center justify-center gap-[15px] text-[20px] font-normal text-[#1f2937] no-underline transition-colors hover:bg-[#f7f8fd] hover:border-[#93a8d4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12affe] focus-visible:ring-offset-2`}
          >
            <img
              src={Google}
              alt=""
              aria-hidden="true"
              className="w-6 h-6 shrink-0"
            />
            <span>Login with Google</span>
          </a>
        </div>
      </div>
    </section>
  );
};

export default Login;
