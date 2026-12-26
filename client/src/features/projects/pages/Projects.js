import React, { useState } from 'react';
import ProjectList from '../components/ProjectList';
import ProjectToast from "../components/ProjectToast";
import ProjectSetupModal from "../components/ProjectSetupModal";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import useFetchUsers from "../../members/hooks/useFetchUsers";
import useGetProjects from '../hooks/useGetProjects';
import { createProject, deleteProject, isProjectSetupConflictError, updateProjectSetup } from "../api/projectApi";

function Projects() {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [saveNotice, setSaveNotice] = useState("");
  const projects = useGetProjects();
  const queryClient = useQueryClient();

  const users = useFetchUsers();

  const saveProject = (project) => {
    if (editingProject) {
      return updateProjectSetup(editingProject.projectId, project);
    }
    return createProject(project);
  };

  const saveProjectMutation = useMutation({
        mutationFn: saveProject,
        onSuccess: async () => {
          await queryClient.invalidateQueries({ queryKey: ['projects'] });
          setSaveNotice(editingProject ? "Project setup updated successfully." : "Project created successfully.");
          handleCloseModal();
        },
    });

  const deleteProjectMutation = useMutation({
        mutationFn: deleteProject,
        onSuccess: (data) => {
          queryClient.invalidateQueries(['projects']);
        },
        onError: (error) => {
          console.error('Error deleting project:', error);
          alert('Failed to delete project. Please try again.');
        }
    });

  const handleOpenModal = () => {
    saveProjectMutation.reset();
    setEditingProject(null);
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (project) => {
    saveProjectMutation.reset();
    setEditingProject(project);
    setIsCreateModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsCreateModalOpen(false);
    setEditingProject(null);
  };

  const handleReloadEditingProject = async () => {
    if (!editingProject) return null;
    const result = await projects.refetch();
    if (result.isError) {
      throw result.error || new Error("Failed to reload project.");
    }
    const freshProject = (result.data || []).find(
      (item) => String(item.projectId ?? item.id) === String(editingProject.projectId ?? editingProject.id),
    ) || null;
    if (freshProject) {
      setEditingProject(freshProject);
      saveProjectMutation.reset();
    }
    return freshProject;
  };

  const handleDeleteProject = (projectId) => {
    deleteProjectMutation.mutate(projectId);
  };

  return (
    <div className='p-5'>
      <ProjectToast message={saveNotice} onDismiss={setSaveNotice} />
      <div className='flex flex-row flex-wrap justify-between items-center gap-3 w-full lg:w-10/12'>
        <h1 className='text-[40px] text-[#FF7B7B]'>Projects</h1>
        <button className="btn btn-primary" onClick={handleOpenModal}>Add New Project</button>
      </div>      {projects.isLoading 
        ? <div className="flex flex-col gap-2">
            <div className="skeleton h-20"></div>
            <div className="skeleton h-20"></div>
            <div className="skeleton h-20"></div>
          </div>
        : <ProjectList projects={ projects.data } onDeleteProject={handleDeleteProject} onEditProject={handleOpenEditModal}></ProjectList>
      }

      {isCreateModalOpen && (
        <ProjectSetupModal
          project={editingProject}
          users={users}
          isSaving={saveProjectMutation.isPending}
          onClose={handleCloseModal}
          onSubmit={(payload) => saveProjectMutation.mutate(payload)}
          isConflict={Boolean(editingProject) && saveProjectMutation.isError && isProjectSetupConflictError(saveProjectMutation.error)}
          onReloadProject={editingProject ? handleReloadEditingProject : undefined}
          submitError={saveProjectMutation.isError
            ? saveProjectMutation.error?.normalizedMessage
              || "Failed to save project. Please try again."
            : ""}
        />
      )}

    </div>
  );
}

export default Projects;
