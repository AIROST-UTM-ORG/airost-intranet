import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "react-router-dom";
import { ProjectDocumentationLink } from "features/documentation";
import useAuth from "../../../hooks/useAuth";
import useFetchUsers from "../../members/hooks/useFetchUsers";
import ProjectToast from "../components/ProjectToast";
import ProjectSetupModal from "../components/ProjectSetupModal";
import useGetProjects from "../hooks/useGetProjects";
import { isProjectSetupConflictError, updateProjectSetup } from "../api/projectApi";

const errorMessage = (error) => error?.normalizedMessage || "Unable to load project. Please try again.";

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
  const [saveNotice, setSaveNotice] = useState("");

  const project = useMemo(
    () => (projectsQuery.data || []).find((item) => String(item.projectId ?? item.id) === String(id)),
    [projectsQuery.data, id],
  );

  const updateMutation = useMutation({
    mutationFn: (payload) => updateProjectSetup(id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await queryClient.invalidateQueries({ queryKey: ["project", id] });
      setSaveNotice("Project setup updated successfully.");
      setIsEditOpen(false);
    },
  });

  const openEditor = () => {
    updateMutation.reset();
    setIsEditOpen(true);
  };

  const closeEditor = () => {
    updateMutation.reset();
    setIsEditOpen(false);
  };

  const handleReloadProject = async () => {
    const result = await projectsQuery.refetch();
    if (result.isError) {
      throw result.error || new Error("Failed to reload project.");
    }
    const freshProject = (result.data || []).find(
      (item) => String(item.projectId ?? item.id) === String(id),
    ) || null;
    if (freshProject) {
      updateMutation.reset();
    }
    return freshProject;
  };

  if (projectsQuery.isLoading) return <main className="px-5 pb-5"><p role="status">Loading project...</p></main>;
  if (projectsQuery.isError) return <main className="px-5 pb-5"><p className="alert alert-error" role="alert">{errorMessage(projectsQuery.error)}</p></main>;
  if (!project) return <main className="px-5 pb-5"><p role="status">Project not found.</p></main>;

  const currentLead = project.members?.find((member) => member.role === "lead");
  const leadName = currentLead?.user?.name || project.lead || "Not assigned";
  return (
    <main className="px-5 pb-5">
      <ProjectToast message={saveNotice} onDismiss={setSaveNotice} />
      <button
        type="button"
        onClick={() => navigate("/projects")}
        className="mb-3 mt-2 flex items-center gap-2 text-sm text-[#686868] transition-colors hover:text-[#171717] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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

      {isEditOpen && (
        <ProjectSetupModal
          project={project}
          users={usersQuery}
          isSaving={updateMutation.isPending}
          onClose={closeEditor}
          onSubmit={(payload) => updateMutation.mutate(payload)}
          isConflict={updateMutation.isError && isProjectSetupConflictError(updateMutation.error)}
          onReloadProject={handleReloadProject}
          submitError={updateMutation.isError ? errorMessage(updateMutation.error) : ""}
          memberSectionLabel="Project members"
        />
      )}
    </main>
  );
};

export default ProjectDetails;
