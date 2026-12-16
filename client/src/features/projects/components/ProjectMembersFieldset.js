import { useEffect, useState } from "react";
import useProjectTaskAssignments from "../hooks/useProjectTaskAssignments";

const ProjectMembersFieldset = ({
  project,
  users,
  selectedMembers,
  setSelectedMembers,
  projectLeadId,
  memberSectionLabel,
  onTaskAssignmentsUnavailableChange,
  onTaskCountsChange,
}) => {
  const [newMemberId, setNewMemberId] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("member");
  const { taskBoardQuery, taskCountByMember, availableUsers } = useProjectTaskAssignments({
    project,
    users,
    selectedMembers,
  });
  useEffect(() => {
    onTaskAssignmentsUnavailableChange(
      Boolean(project && (taskBoardQuery.isLoading || taskBoardQuery.isFetching || taskBoardQuery.isError))
    );
  }, [
    onTaskAssignmentsUnavailableChange, 
    project, 
    taskBoardQuery.isError, 
    taskBoardQuery.isFetching, 
    taskBoardQuery.isLoading]
  );
  useEffect(() => {
    onTaskCountsChange(taskCountByMember);
  }, [onTaskCountsChange, taskCountByMember]);

  const addProjectMember = () => {
    if (!newMemberId || selectedMembers.some(({ userId }) => userId === newMemberId)) return;
    setSelectedMembers((current) => [...current, { userId: newMemberId, role: newMemberRole }]);
    setNewMemberId("");
    setNewMemberRole("member");
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-lg border border-base-300 p-4">
      <legend className="px-1 text-sm font-semibold">{memberSectionLabel}</legend>
      {project && taskBoardQuery.isLoading && (
        <p className="text-sm text-gray-500" role="status">Checking task assignments...</p>
      )}
      {project && taskBoardQuery.isError && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-800" role="alert">
          <p className="text-sm">
            Could not check task assignments: {taskBoardQuery.error?.response?.data?.error?.message || taskBoardQuery.error?.message || "Please try again."}
          </p>
          <button
            type="button"
            className="btn btn-xs btn-outline btn-error shrink-0"
            onClick={() => taskBoardQuery.refetch()}
            disabled={taskBoardQuery.isFetching}
          >
            {taskBoardQuery.isFetching ? "Retrying..." : "Retry"}
          </button>
        </div>
      )}
      {users.isLoading && <p className="text-sm text-gray-500" role="status">Loading members...</p>}
      {users.isError && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-red-800" role="alert">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 font-bold text-red-700" aria-hidden="true">
            !
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Unable to load project members</p>
            <p className="mt-0.5 text-xs text-red-700">The member list is temporarily unavailable. Try again later.</p>
          </div>
        </div>
      )}
      {!users.isLoading && !users.isError && selectedMembers.length === 0 && (
        <p className="text-sm text-gray-500">No additional members selected.</p>
      )}
      {selectedMembers.map((member) => {
        const user = availableUsers.find((item) => String(item._id || item.id) === member.userId);
        const taskCount = taskCountByMember.get(member.userId) || 0;
        const memberName = user?.name || member.userId;
        return (
          <div className="flex items-center justify-between gap-2 border-t border-gray-200 py-2" key={member.userId}>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span className="min-w-0 break-words text-sm">{memberName}</span>
              {!!taskCount && (
                <span
                  className="badge badge-sm badge-info shrink-0"
                  role="status"
                  aria-label={`Assigned to ${taskCount} task${taskCount === 1 ? "" : "s"}`}
                  title={`${taskCount} assigned task${taskCount === 1 ? "" : "s"}`}
                >
                  {taskCount} task{taskCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <select
              aria-label={`Role for ${memberName}`}
              className="select select-bordered select-sm text-sm"
              value={member.role}
              onChange={(event) => setSelectedMembers((current) => current.map((entry) => entry.userId === member.userId ? { ...entry, role: event.target.value } : entry))}
            >
              <option value="member">Member</option>
              <option value="advisor">Advisor</option>
            </select>
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              aria-label={`Remove ${memberName}`}
              title={taskCount ? `Reassign or unassign this member's ${taskCount} task${taskCount === 1 ? "" : "s"} first` : undefined}
              disabled={taskCount > 0}
              onClick={() => setSelectedMembers((current) => current.filter((entry) => entry.userId !== member.userId))}
            >Remove</button>
          </div>
        );
      })}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <select
          aria-label="Choose a project member"
          className="select select-bordered w-full min-w-0 flex-1 text-sm"
          value={newMemberId}
          onChange={(event) => setNewMemberId(event.target.value)}
          disabled={users.isLoading || users.isError}
        >
          <option value="">Choose a member</option>
          {availableUsers
            .filter((user) => String(user._id || user.id) !== String(projectLeadId || "")
              && !selectedMembers.some(({ userId }) => userId === String(user._id || user.id)))
            .map((user) => <option key={user._id || user.id} value={user._id || user.id}>{user.name}</option>)}
        </select>
        <select
          aria-label="New member role"
          className="select select-bordered text-sm"
          value={newMemberRole}
          onChange={(event) => setNewMemberRole(event.target.value)}
          disabled={users.isLoading || users.isError}
        >
          <option value="member">Member</option>
          <option value="advisor">Advisor</option>
        </select>
        <button className="btn btn-sm btn-outline text-sm" type="button" onClick={addProjectMember} disabled={!newMemberId || users.isLoading || users.isError}>Add</button>
      </div>
    </fieldset>
  );
};

export default ProjectMembersFieldset;
