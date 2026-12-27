import { useCallback, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import Modal from "../../../shared/components/Dialog/Modal";
import CloseConfirmationModal from "../../../shared/components/Dialog/CloseConfirmationModal";
import ProjectMembersFieldset from "./ProjectMembersFieldset";
import useProjectTaskAssignments from "../hooks/useProjectTaskAssignments";

const ProjectSetupModal = ({
  project,
  users,
  isSaving,
  onClose,
  onSubmit,
  submitError,
  memberSectionLabel = "Select project members",
}) => {
  const leadMembership = project?.members?.find((member) => member.role === "lead");
  const { register, handleSubmit, reset, watch, formState: { errors, isDirty } } = useForm({
    defaultValues: {
      title: project?.title || "",
      description: project?.description || "",
      lead: String(project?.leadId || leadMembership?.userId || ""),
    },
  });
  const initialMembersRef = useRef(null);
  const initialLeadId = String(project?.leadId || leadMembership?.userId || "");
  if (initialMembersRef.current === null) {
    initialMembersRef.current = (project?.members || [])
      .filter((member) => member.role !== "lead")
      .map(({ userId, role }) => ({ userId: String(userId), role }));
  }
  const [selectedMembers, setSelectedMembers] = useState(() => initialMembersRef.current);
  const [showDiscardConfirmation, setShowDiscardConfirmation] = useState(false);
  const [outgoingLeadTaskError, setOutgoingLeadTaskError] = useState("");
  const [taskAssignmentsUnavailable, setTaskAssignmentsUnavailable] = useState(Boolean(project));
  const availableUsers = Array.isArray(users.data) ? users.data : users.data?.data || [];
  const projectLeadId = watch("lead");
  const { taskBoardQuery, taskCountByMember } = useProjectTaskAssignments({
    project,
    users,
    selectedMembers,
    additionalMemberIds: [initialLeadId, projectLeadId].filter(Boolean),
  });
  const leadField = register("lead", { required: "Select a project lead." });
  const updateTaskAssignmentsAvailability = useCallback((unavailable) => {
    setTaskAssignmentsUnavailable(unavailable);
  }, []);
  useEffect(() => {
    updateTaskAssignmentsAvailability(
      Boolean(project && (taskBoardQuery.isLoading || taskBoardQuery.isFetching || taskBoardQuery.isError))
    );
  }, [project, taskBoardQuery.isError, taskBoardQuery.isFetching, taskBoardQuery.isLoading, updateTaskAssignmentsAvailability]);
  const sortMembers = (members) => [...members].sort((a, b) => a.userId.localeCompare(b.userId));
  const membersAreDirty = JSON.stringify(sortMembers(selectedMembers))
    !== JSON.stringify(sortMembers(initialMembersRef.current));
  const submittedMembers = selectedMembers.filter(({ userId }) => userId !== projectLeadId);

  const submitProjectSetup = (data) => {
    const outgoingLeadIsSelectedMember = selectedMembers.some(({ userId }) => userId === initialLeadId);
    const outgoingLeadTaskCount = taskCountByMember.get(initialLeadId) || 0;
    const outgoingLeadHasAssignedTasks = project
      && initialLeadId
      && projectLeadId !== initialLeadId
      && outgoingLeadTaskCount > 0;

    if (outgoingLeadHasAssignedTasks && !outgoingLeadIsSelectedMember) {
      const outgoingLeadName = availableUsers.find((user) => String(user._id || user.id) === initialLeadId)?.name
        || project?.members?.find((member) => String(member.userId) === initialLeadId)?.user?.name
        || "User";
      setOutgoingLeadTaskError(
        `${outgoingLeadName} has ${outgoingLeadTaskCount} assigned task${outgoingLeadTaskCount === 1 ? "" : "s"}. Keep them as a project member or reassign their task${outgoingLeadTaskCount === 1 ? "" : "s"} before removing them.`,
      );
      return;
    }

    setOutgoingLeadTaskError("");
    onSubmit({ ...data, title: data.title.trim(), members: submittedMembers });
  };

  const requestClose = () => {
    if (isSaving) return;
    if (isDirty || membersAreDirty) {
      setShowDiscardConfirmation(true);
      return;
    }
    onClose();
  };

  const discardChanges = () => {
    reset();
    setSelectedMembers(initialMembersRef.current);
    setShowDiscardConfirmation(false);
    onClose();
  };

  const changeProjectLead = (event, onChange) => {
    setOutgoingLeadTaskError("");
    onChange(event);
  };

  const updateSelectedMembers = useCallback((update) => {
    setOutgoingLeadTaskError("");
    setSelectedMembers(update);
  }, []);

  return (
    <>
    <Modal
      isOpen
      onClose={requestClose}
      closeOnBackdrop={!isSaving}
      closeOnEsc={!isSaving}
      title={project ? "Edit project setup" : "Add New Project"}
      size="md"
    >
      <form
        noValidate
        onSubmit={handleSubmit(submitProjectSetup)}
        className="mt-5"
      >
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-base-content">Project Title</span>
            <input
              {...register("title", {
                required: "Project title is required.",
                validate: (value) => value.trim().length > 0 || "Project title cannot be blank.",
              })}
              type="text"
              className="input input-bordered h-12 w-full text-base"
              placeholder="Airost Intranet"
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "project-title-error" : undefined}
              required
              maxLength={120}
            />
          </label>
          {errors.title && <p id="project-title-error" className="text-sm text-red-600" role="alert">{errors.title.message}</p>}
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-base-content">Description</span>
            <textarea {...register("description")} rows={5} className="textarea textarea-bordered h-36 w-full resize-none text-base leading-relaxed" placeholder="Describe your project" />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="flex items-center gap-2 text-sm font-semibold text-base-content">
              Project lead
            </span>
            <select
              {...leadField}
              value={projectLeadId}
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
          <ProjectMembersFieldset
            project={project}
            users={users}
            outgoingLeadTaskError={outgoingLeadTaskError}
            taskBoardQuery={taskBoardQuery}
            taskCountByMember={taskCountByMember}
            availableUsers={availableUsers}
            selectedMembers={selectedMembers}
            setSelectedMembers={updateSelectedMembers}
            projectLeadId={projectLeadId}
            memberSectionLabel={memberSectionLabel}
          />
          {submitError && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800" role="alert">
              {submitError}
            </div>
          )}
          <div>
            <button className="btn btn-neutral text-sm" type="submit" disabled={isSaving || users.isLoading || users.isError || taskAssignmentsUnavailable}>
              {isSaving ? (project ? "Saving..." : "Creating...") : (project ? "Save changes" : "Submit")}
            </button>
          </div>
        </div>
      </form>
    </Modal>
    <CloseConfirmationModal
      isOpen={showDiscardConfirmation}
      onKeepEditing={() => setShowDiscardConfirmation(false)}
      onDiscard={discardChanges}
    />
    </>
  );
};

export default ProjectSetupModal;
