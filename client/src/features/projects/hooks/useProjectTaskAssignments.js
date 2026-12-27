import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { getProjectTracking } from "../api/projectApi";

const normalizeIdentity = (value) => {
  const identity = value && typeof value === "object" ? value._id || value.id : value;
  if (identity == null) return "";
  const normalized = String(identity).trim().toLowerCase();
  return normalized === "no_assignee" ? "" : normalized;
};

const useProjectTaskAssignments = ({ project, users, selectedMembers, additionalMemberIds = [] }) => {
  const availableUsers = Array.isArray(users.data) ? users.data : users.data?.data || [];
  const taskBoardQuery = useQuery({
    queryKey: ["projectBoard", project?.projectId],
    queryFn: ({ signal }) => getProjectTracking(project.projectId, signal),
    enabled: project?.projectId != null,
  });

  const memberByTaskIdentity = useMemo(() => {
    const identityCounts = new Map();
    for (const user of availableUsers) {
      for (const value of [user.email, user.name]) {
        const identity = normalizeIdentity(value);
        if (identity) identityCounts.set(identity, (identityCounts.get(identity) || 0) + 1);
      }
    }

    const membersById = new Map(selectedMembers.map((member) => [String(member.userId), member]));
    for (const memberId of additionalMemberIds) {
      const normalizedId = String(memberId || "");
      if (normalizedId && !membersById.has(normalizedId)) {
        membersById.set(normalizedId, { userId: normalizedId });
      }
    }

    const identities = new Map();
    for (const member of membersById.values()) {
      const memberId = normalizeIdentity(member.userId);
      if (!memberId) continue;
      identities.set(memberId, member.userId);
      const user = availableUsers.find((item) => normalizeIdentity(item._id || item.id) === memberId);
      for (const value of [user?.email, user?.name]) {
        const identity = normalizeIdentity(value);
        if (identity && identityCounts.get(identity) === 1) identities.set(identity, member.userId);
      }
    }
    return identities;
  }, [additionalMemberIds, availableUsers, selectedMembers]);

  const taskCountByMember = useMemo(() => {
    const counts = new Map();
    for (const task of taskBoardQuery.data?.tasks || []) {
      const memberId = memberByTaskIdentity.get(normalizeIdentity(task.assignee));
      if (memberId) counts.set(memberId, (counts.get(memberId) || 0) + 1);
    }
    return counts;
  }, [memberByTaskIdentity, taskBoardQuery.data]);

  return { taskBoardQuery, taskCountByMember, availableUsers };
};

export default useProjectTaskAssignments;
