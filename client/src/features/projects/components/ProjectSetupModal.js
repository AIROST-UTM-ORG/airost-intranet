import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import apiClient from "../../../shared/api/client";
import Modal from "../../../shared/components/Dialog/Modal";

const normalizeIdentity = (value) => {
  const identity = value && typeof value === "object" ? value._id || value.id : value;
  if (identity == null) return "";
  const normalized = String(identity).trim().toLowerCase();
  return normalized === "no_assignee" ? "" : normalized;
};

const ProjectSetupModal = ({
  project,
  users,
  isSaving,
  onClose,
  onSubmit,
  submitError,
  titleLabel = "Project Title",
  titleRequiredMessage = "Project title is required.",
  titleMaxLength,
  memberSectionLabel = "Select project members",
  showLeadLabel = false,
  showCancelButton = false,
  submitButtonClassName = "btn btn-neutral text-sm",
  size = "md",
  userErrorMessage = "The member list is temporarily unavailable. Try again.",
}) => {
  const leadMembership = project?.members?.find((member) => member.role === "lead");
  const { register, handleSubmit, watch, formState: { errors } } = useForm({
    defaultValues: {
      title: project?.title || "",
      description: project?.description || "",
      lead: String(project?.leadId || leadMembership?.userId || ""),
    },
  });
  const [selectedMembers, setSelectedMembers] = useState(() =>
    (project?.members || [])
      .filter((member) => member.role !== "lead")
      .map(({ userId, role }) => ({ userId: String(userId), role })),
  );
  const [newMemberId, setNewMemberId] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("member");
  const availableUsers = Array.isArray(users.data) ? users.data : users.data?.data || [];
  const projectLeadId = watch("lead");
  const leadField = register("lead", { required: "Select a project lead." });
  const taskBoardQuery = useQuery({
    queryKey: ["projectBoard", project?.projectId],
    queryFn: async () => {
      const response = await apiClient.get(`/projects/tracking/${project.projectId}`);
      return response.data.data ?? response.data;
    },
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

    const identities = new Map();
    for (const member of selectedMembers) {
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
  }, [availableUsers, selectedMembers]);
  const taskCountByMember = useMemo(() => {
    const counts = new Map();
    for (const task of taskBoardQuery.data?.tasks || []) {
      const memberId = memberByTaskIdentity.get(normalizeIdentity(task.assignee));
      if (memberId) counts.set(memberId, (counts.get(memberId) || 0) + 1);
    }
    return counts;
  }, [memberByTaskIdentity, taskBoardQuery.data]);

  const addProjectMember = () => {
    if (!newMemberId || selectedMembers.some(({ userId }) => userId === newMemberId)) return;
    setSelectedMembers((current) => [...current, { userId: newMemberId, role: newMemberRole }]);
    setNewMemberId("");
    setNewMemberRole("member");
  };

  const changeProjectLead = (event, onChange) => {
    const nextLead = event.target.value;
    onChange(event);
    setSelectedMembers((current) => current.filter(({ userId }) => userId !== nextLead));
  };

  return (
    <Modal
      isOpen
      onClose={() => !isSaving && onClose()}
      closeOnBackdrop={!isSaving}
      closeOnEsc={!isSaving}
      title={project ? "Edit project setup" : "Add New Project"}
      size={size}
    >
      <form
        action="POST"
        noValidate
        onSubmit={handleSubmit((data) => onSubmit({ ...data, members: selectedMembers }))}
        className="mt-5"
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-base-content">{titleLabel}</span>
            <input
              {...register("title", {
                required: titleRequiredMessage,
                validate: (value) => value.trim().length > 0 || `${titleLabel.toLowerCase()} cannot be blank.`,
                ...(titleMaxLength ? {
                  maxLength: {
                    value: titleMaxLength,
                    message: `${titleLabel} must be ${titleMaxLength} characters or fewer.`,
                  },
                } : {}),
              })}
              type="text"
              className="input input-bordered h-12 w-full text-base"
              placeholder="Airost Intranet"
              maxLength={titleMaxLength}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "project-title-error" : undefined}
              required
            />
          </label>
          {errors.title && <p id="project-title-error" className="text-sm text-red-600" role="alert">{errors.title.message}</p>}
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-base-content">Description</span>
            <textarea {...register("description")} rows={5} className="textarea textarea-bordered h-36 w-full resize-none text-base leading-relaxed" placeholder="Describe your project" />
          </label>
          <label className={showLeadLabel ? "flex flex-col gap-1.5" : "contents"}>
            {showLeadLabel && <span className="text-sm font-semibold text-base-content">Project lead</span>}
            <select
              {...leadField}
              onChange={(event) => changeProjectLead(event, leadField.onChange)}
              aria-label="Project lead"
              aria-invalid={Boolean(errors.lead)}
              aria-describedby={errors.lead ? "project-lead-error" : undefined}
              required
              className="select select-bordered w-full"
              disabled={users.isLoading || users.isError}
            >
              <option value="">Select a project lead</option>
              {availableUsers.map((user) => <option key={user._id || user.id} value={user._id || user.id}>{user.name}</option>)}
            </select>
          </label>
          {errors.lead && <p id="project-lead-error" className="text-sm text-red-600" role="alert">{errors.lead.message}</p>}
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
                  <p className="mt-0.5 text-xs text-red-700">{userErrorMessage}</p>
                </div>
              </div>
            )}
            {!users.isLoading && !users.isError && selectedMembers.length === 0 && (
              <p className="text-sm text-gray-500">No additional members selected.</p>
            )}
            {selectedMembers.map((member) => {
              const user = availableUsers.find((item) => String(item._id || item.id) === member.userId);
              return (
                <div className="flex items-center justify-between gap-2 border-t border-gray-200 py-2" key={member.userId}>
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="min-w-0 break-words text-sm">{user?.name || member.userId}</span>
                    {!!taskCountByMember.get(member.userId) && (
                      <span
                        className="badge badge-sm badge-info shrink-0"
                        role="status"
                        aria-label={`Assigned to ${taskCountByMember.get(member.userId)} task${taskCountByMember.get(member.userId) === 1 ? "" : "s"}`}
                        title={`${taskCountByMember.get(member.userId)} assigned task${taskCountByMember.get(member.userId) === 1 ? "" : "s"}`}
                      >
                        {taskCountByMember.get(member.userId)} task{taskCountByMember.get(member.userId) === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                  <select
                    aria-label={`Role for ${user?.name || member.userId}`}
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
                    aria-label={`Remove ${user?.name || member.userId}`}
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
          {submitError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
              {submitError}
            </div>
          )}
          <div className={showCancelButton ? "modal-action" : "contents"}>
            {showCancelButton && (
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isSaving}>Cancel</button>
            )}
            <button className={submitButtonClassName} type="submit" disabled={isSaving || users.isLoading || users.isError}>
              {isSaving ? (project ? "Saving..." : "Creating...") : (project ? "Save changes" : "Submit")}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};

export default ProjectSetupModal;
