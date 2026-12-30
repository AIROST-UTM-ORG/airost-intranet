import { useState, useCallback } from "react";
import {
  listSpaces,
  listProjects,
  listMembers,
} from "../api/spaceApi";
import { extractError as sharedExtractError } from "../../shared/api/client";
import {
  SEED_PROJECTS,
  SEED_USERS,
  isMockMode,
} from "../../shared/api/mockData";

/**
 * Custom hook to manage spaces overview, projects, members, and initial data loading.
 */
export const useSpaceList = () => {
  const [spaces, setSpaces] = useState([]);
  const [projects, setProjects] = useState(() => (isMockMode() ? SEED_PROJECTS : []));
  const [members, setMembers] = useState(() => (isMockMode() ? SEED_USERS : []));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [projectsError, setProjectsError] = useState(null);
  const [membersError, setMembersError] = useState(null);

  const handleAuthError = useCallback((err) => {
    if (
      err?.status === 401 ||
      err?.code === "UNAUTHENTICATED" ||
      err?.response?.status === 401 ||
      err?.response?.data?.error?.code === "UNAUTHENTICATED"
    ) {
      window.location.href = "/login";
      return true;
    }
    return false;
  }, []);

  const extractError = useCallback(
    (err, defaultMsg = "Operation failed") => sharedExtractError(err, defaultMsg),
    []
  );

  const loadAuxData = useCallback(async () => {
    setProjectsError(null);
    setMembersError(null);
    try {
      const projPromise = listProjects()
        .then((data) => {
          setProjects(data);
          setProjectsError(null);
        })
        .catch((err) => {
          setProjects([]);
          setProjectsError(sharedExtractError(err, "Failed to load projects").message);
        });

      const memberPromise = listMembers()
        .then((data) => {
          setMembers(data);
          setMembersError(null);
        })
        .catch((err) => {
          setMembers([]);
          setMembersError(sharedExtractError(err, "Failed to load members").message);
        });

      await Promise.all([projPromise, memberPromise]);
    } catch {
      // Ignore aux loading errors
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setProjectsError(null);
    setMembersError(null);
    try {
      const [spaceData, projData, memberData] = await Promise.all([
        listSpaces(),
        listProjects().catch((err) => {
          setProjectsError(sharedExtractError(err, "Failed to load projects").message);
          throw err;
        }),
        listMembers().catch((err) => {
          setMembersError(sharedExtractError(err, "Failed to load members").message);
          throw err;
        }),
      ]);
      setSpaces(spaceData);
      setProjects(projData);
      setMembers(memberData);
      return true;
    } catch (err) {
      if (handleAuthError(err)) return false;
      setError(sharedExtractError(err, "Failed to load spaces").message);
      return false;
    } finally {
      setLoading(false);
    }
  }, [handleAuthError]);

  return {
    spaces,
    setSpaces,
    projects,
    setProjects,
    members,
    setMembers,
    loading,
    setLoading,
    error,
    setError,
    projectsError,
    setProjectsError,
    membersError,
    setMembersError,
    loadInitialData,
    loadAuxData,
    handleAuthError,
    extractError,
  };
};
