import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { ProjectDocumentationLink } from "features/documentation";
import useAuth from "../../../hooks/useAuth";
import useFetchUsers from "../../members/hooks/useFetchUsers";
import apiClient from "../../../shared/api/client";
import Modal from "../../../shared/components/Dialog/Modal";
import ProjectSnackbar from "../components/ProjectSnackbar";
import useGetProjects from "../hooks/useGetProjects";

const roles = ["advisor", "member"];
const errorMessage = (error) =>
  error?.response?.data?.error?.message || error?.message || "Unable to update project. Please try again.";

const ProjectDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const positions = Array.isArray(user?.positions) ? user.positions : [user?.positions];
  const isAdmin = positions.some(
    (position) => typeof position === "string" && position.trim().toLowerCase() === "admin",
  );
  const projectsQuery = useGetProjects();
  const usersQuery = useFetchUsers();
  const queryClient = useQueryClient();
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [formError, setFormError] = useState("");
  const [notification, setNotification] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [lead, setLead] = useState("");
  const [members, setMembers] = useState([]);
  const [newMember, setNewMember] = useState("");

  const project = useMemo(
    () => (projectsQuery.data || []).find((item) => String(item.projectId ?? item.id) === String(id)),
    [projectsQuery.data, id],
  );
  const users = Array.isArray(usersQuery.data) ? usersQuery.data : usersQuery.data?.data || [];
  const userById = useMemo(() => new Map(users.map((item) => [String(item._id || item.id), item])), [users]);

  const updateMutation = useMutation({
    mutationFn: (payload) => apiClient.put(`/projects/${id}/setup`, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await queryClient.invalidateQueries({ queryKey: ["project", id] });
      setNotification({ type: "success", message: "Project setup updated successfully." });
      setIsEditOpen(false);
    },
    onError: (error) => setNotification({ type: "error", message: errorMessage(error) }),
  });

  const openEditor = () => {
    const projectLead = project?.members?.find((member) => member.role === "lead");
    setTitle(project?.title || "");
    setDescription(project?.description || "");
    setLead(String(project?.leadId || projectLead?.userId || ""));
    setMembers((project?.members || [])
      .filter((member) => member.role !== "lead")
      .map(({ userId, role }) => ({ userId: String(userId), role })));
    setFormError("");
    setNotification(null);
    setIsEditOpen(true);
  };

  const addMember = () => {
    if (!newMember || newMember === lead || members.some((member) => member.userId === newMember)) return;
    setMembers((current) => [...current, { userId: newMember, role: "member" }]);
    setNewMember("");
  };

  const changeLead = (nextLead) => {
    setMembers((current) => {
      const next = current.filter((member) => member.userId !== nextLead);
      if (lead && lead !== nextLead && !next.some((member) => member.userId === lead)) {
        next.push({ userId: lead, role: "member" });
      }
      return next;
    });
    setLead(nextLead);
  };

  const submit = (event) => {
    event.preventDefault();
    setFormError("");
    if (!title.trim()) return setFormError("Project name is required.");
    if (!lead) return setFormError("Select a project lead.");
    updateMutation.mutate({
      title: title.trim(),
      description,
      lead,
      members: members.filter((member) => member.userId !== lead),
    });
  };

  if (projectsQuery.isLoading) return <main className="px-5 pb-5"><p role="status">Loading project...</p></main>;
  if (projectsQuery.isError) return <main className="px-5 pb-5"><p className="alert alert-error" role="alert">{errorMessage(projectsQuery.error)}</p></main>;
  if (!project) return <main className="px-5 pb-5"><p role="status">Project not found.</p></main>;

  const currentLead = project.members?.find((member) => member.role === "lead");
  const leadName = currentLead?.user?.name || project.lead || "Not assigned";
  return (
    <main className="px-5 pb-5">
      <button
        type="button"
        onClick={() => navigate("/projects")}
        className="mb-3 mt-2 flex items-center gap-2 text-sm text-[#686868] transition-colors hover:text-[#171717] focus:outline-none"
        data-testid="back-to-projects-btn"
      >
        <span aria-hidden="true">←</span>
        <span>Back to Projects</span>
      </button>
      <header className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-500">Project overview</p>
          <h1 className="mt-1 text-[35px] text-[#FF7B7B] underline">{project.title}</h1>
        </div>
        {isAdmin && <button className="btn btn-primary" type="button" onClick={openEditor}>Edit project</button>}
      </header>
      <div className="flex flex-col lg:flex-row lg:justify-around lg:gap-6">
        <section
          className="mt-6 min-h-[100px] w-full min-w-0 overflow-hidden rounded-[10px] bg-white p-5 shadow-[0_2px_4px_rgba(0,0,0,0.2)] lg:w-auto lg:max-w-[800px] lg:flex-1"
          aria-label="Project details"
        >
          <h2 className="text-[28px]">Description</h2>
          <p className="pb-6 pt-2.5 pr-2.5 text-[13px]">{project.description || "No description has been added."}</p>
          <h2 className="text-[28px]">Resources</h2>
          <p className="pb-6 pt-2.5 pr-2.5 text-[13px]">
            Project handbook: <ProjectDocumentationLink projectId={project._id || project.id || id} project={project} />
          </p>
        </section>
        <aside className="mt-6 min-h-[150px] w-full rounded-[10px] bg-white p-5 shadow-[0_2px_4px_rgba(0,0,0,0.2)] lg:w-[260px] lg:shrink-0 lg:self-start">
          <h2 className="text-[25px]">Project team</h2>
          <p className="pb-4 pt-2.5 text-[13px]"><strong>Lead</strong><br />{leadName}</p>
          {!!project.members?.filter((member) => member.role !== "lead").length && (
            <ul className="space-y-2">
              {project.members.filter((member) => member.role !== "lead").map((member) => (
                <li className="flex items-center justify-between gap-3 border-t border-gray-200 py-2" key={member.userId}>
                  <span className="min-w-0 break-words">{member.user?.name || member.userId}</span>
                  <span className="shrink-0 text-xs capitalize text-gray-500">{member.role}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <Modal isOpen={isEditOpen} onClose={() => !updateMutation.isPending && setIsEditOpen(false)} title="Edit project setup" size="lg">
        <form className="mt-5 flex flex-col gap-4" onSubmit={submit}>
          <label className="form-control">
            <span className="label-text mb-1.5 font-semibold">Project name</span>
            <input className="input input-bordered w-full" value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={120} />
          </label>
          <label className="form-control">
            <span className="label-text mb-1.5 font-semibold">Description</span>
            <textarea className="textarea textarea-bordered w-full" rows="3" value={description} onChange={(event) => setDescription(event.target.value)} />
          </label>
          {usersQuery.isError && <p className="alert alert-error" role="alert">Could not load members: {errorMessage(usersQuery.error)}</p>}
          <label className="form-control">
            <span className="label-text mb-1.5 font-semibold">Project lead</span>
            <select className="select select-bordered w-full" value={lead} onChange={(event) => changeLead(event.target.value)} required disabled={usersQuery.isLoading || usersQuery.isError}>
              <option value="">Select a project lead</option>
              {users.map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.name}</option>)}
            </select>
          </label>
          <fieldset className="flex min-w-0 flex-col gap-2 rounded-lg border border-base-300 p-4">
            <legend className="px-1 font-bold">Project members</legend>
            {members.length === 0 && <p className="text-sm text-gray-500">No additional members selected.</p>}
            {members.map((member) => (
              <div className="flex items-center justify-between gap-3 border-t border-gray-200 py-2" key={member.userId}>
                <span className="min-w-0 flex-1 break-words">{userById.get(member.userId)?.name || member.userId}</span>
                <select aria-label={`Role for ${userById.get(member.userId)?.name || member.userId}`} className="select select-bordered select-sm" value={member.role} onChange={(event) => setMembers((current) => current.map((entry) => entry.userId === member.userId ? { ...entry, role: event.target.value } : entry))}>
                  {roles.map((role) => <option value={role} key={role}>{role}</option>)}
                </select>
                <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remove ${userById.get(member.userId)?.name || member.userId}`} onClick={() => setMembers((current) => current.filter((entry) => entry.userId !== member.userId))}>Remove</button>
              </div>
            ))}
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <select aria-label="Add a project member" className="select select-bordered w-full" value={newMember} onChange={(event) => setNewMember(event.target.value)} disabled={usersQuery.isLoading || usersQuery.isError}>
                <option value="">Select a member</option>
                {users.filter((item) => String(item._id || item.id) !== lead && !members.some((member) => member.userId === String(item._id || item.id))).map((item) => <option key={item._id || item.id} value={item._id || item.id}>{item.name}</option>)}
              </select>
              <button type="button" className="btn btn-outline" onClick={addMember} disabled={!newMember}>Add member</button>
            </div>
          </fieldset>
          {formError && <p className="alert alert-error" role="alert">{formError}</p>}
          <div className="modal-action">
            <button type="button" className="btn btn-ghost" onClick={() => setIsEditOpen(false)} disabled={updateMutation.isPending}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={updateMutation.isPending || usersQuery.isLoading || usersQuery.isError}>
              {updateMutation.isPending ? <><span className="loading loading-spinner loading-sm" /> Saving...</> : "Save changes"}
            </button>
          </div>
        </form>
      </Modal>
      <ProjectSnackbar notification={notification} onDismiss={() => setNotification(null)} />
    </main>
  );
};

export default ProjectDetails;
