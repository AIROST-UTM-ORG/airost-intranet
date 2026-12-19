import React, { useState } from 'react';
import ProjectList from '../components/ProjectList';
import ProjectSetupModal from "../components/ProjectSetupModal";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { message } from 'antd';
import useFetchUsers from "../../members/hooks/useFetchUsers";
import useGetProjects from '../hooks/useGetProjects';
import apiClient from '../../../shared/api/client';

function Projects() {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [messageApi, contextHolder] = message.useMessage();
  const projects = useGetProjects();
  const queryClient = useQueryClient();

  const users = useFetchUsers();

  const saveProject = async ({ title, description, lead, members }) => {
    const payload = {
      title,
      description: description || "",
      lead,
      members: members.filter((member) => member.userId !== lead),
    };
    if (editingProject) {
      return apiClient.put(`/projects/${editingProject.projectId}/setup`, payload);
    }
    return apiClient.post('/projects', payload);
  };

  const deleteProject = async (projectId) => {
      return apiClient.delete(`/projects/${projectId}`);
  };

  const saveProjectMutation = useMutation({
        mutationFn: saveProject,
        onSuccess: async () => {
          await queryClient.invalidateQueries({ queryKey: ['projects'] });
          messageApi.success(editingProject ? "Project setup updated successfully." : "Project created successfully.");
          handleCloseModal();
        },
        onError: (error) => {
          messageApi.error(error.response?.data?.error?.message || error.message || "Failed to save project. Please try again.");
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

  const handleDeleteProject = (projectId) => {
    deleteProjectMutation.mutate(projectId);
  };

  return (
    <div className='p-5'>
      {contextHolder}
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
          submitError={saveProjectMutation.isError
            ? saveProjectMutation.error?.response?.data?.error?.message
              || saveProjectMutation.error?.message
              || "Failed to save project. Please try again."
            : ""}
        />
      )}

    </div>
  );
}

export default Projects;
