import React, { useEffect, useState } from "react";
import { CgProfile } from "react-icons/cg";

const DEFAULT_AVATAR_CLASS = "w-10 h-10 rounded-full object-cover flex-shrink-0";

const UserAvatar = ({
  photoUrl,
  name,
  email,
  className = DEFAULT_AVATAR_CLASS,
  fallbackClassName,
}) => {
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
        className={className}
      />
    );
  }

  const iconClassName =
    fallbackClassName ??
    (className === DEFAULT_AVATAR_CLASS ? `${className} text-gray-400` : className);

  return (
    <CgProfile
      role="img"
      aria-label={label}
      className={iconClassName}
    />
  );
};

export default UserAvatar;
