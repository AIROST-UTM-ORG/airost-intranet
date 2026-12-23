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
      className="min-h-[100dvh] w-full bg-[#e8edf6] flex items-center justify-center px-4 py-8"
    >
      <div className="w-full max-w-[460px] bg-[#f7f8fd] border border-[#cfd7e6] rounded-2xl shadow-[0_12px_32px_rgba(32,39,67,0.10)] overflow-hidden">
        <div className="bg-black h-[136px] w-full px-5 sm:px-6 flex items-center justify-center gap-2.5 sm:gap-3">
          <img
            src="/airost-icon.jpg"
            alt="Airost logo"
            className="w-[122px] sm:w-[136px] h-[48px] sm:h-[54px] object-cover object-center shrink-0"
          />
          <h1
            id="login-heading"
            className="text-[32px] sm:text-[38px] font-semibold leading-none tracking-tight text-white whitespace-nowrap"
          >
            <span className="sr-only">Airost </span>Intranet
          </h1>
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

        <div className="flex flex-col items-center px-5 py-10 sm:px-8 sm:py-12">
          {errorMessage ? (
            <div
              role="alert"
              className="mb-6 w-full max-w-[332px] rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 text-center"
            >
              {errorMessage}
            </div>
          ) : null}

          <a
            href={getGoogleAuthUrl()}
            className="w-full max-w-[332px] h-[54px] px-4 bg-white border border-[#c5d1e8] rounded-[10px] shadow-sm inline-flex items-center justify-center gap-[15px] text-[20px] font-normal text-[#1f2937] no-underline transition-all hover:bg-[#eef2fb] hover:border-[#8fa5d4] hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#12affe] focus-visible:ring-offset-2"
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
