import { useState } from "react";
import { useForm } from "react-hook-form";
import Modal from "../../../shared/components/Dialog/Modal";
import ProjectMembersFieldset from "./ProjectMembersFieldset";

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
  const availableUsers = Array.isArray(users.data) ? users.data : users.data?.data || [];
  const projectLeadId = watch("lead");
  const leadField = register("lead", { required: "Select a project lead." });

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
          <ProjectMembersFieldset
            project={project}
            users={users}
            selectedMembers={selectedMembers}
            setSelectedMembers={setSelectedMembers}
            projectLeadId={projectLeadId}
            memberSectionLabel={memberSectionLabel}
            userErrorMessage={userErrorMessage}
          />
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
