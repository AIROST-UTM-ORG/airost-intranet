import React, { useState } from 'react';
import '../styles/Projects.css';
import ProjectList from '../components/ProjectList';
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import useFetchUsers from "../../members/hooks/useFetchUsers";
import useGetProjects from '../hooks/useGetProjects';
import apiClient from '../../../shared/api/client';
import Modal from '../../../shared/components/Dialog/Modal';

function Projects() {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const projects = useGetProjects();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
  } = useForm();

  const users = useFetchUsers();

  const createProject = async (project) => {
      return apiClient.post('/projects', {
          title: project.title,
          description: project.description ? project.description : "",
          lead: project.lead,
      });
  };

  const deleteProject = async (projectId) => {
      return apiClient.delete(`/projects/${projectId}`);
  };

  const createProjectMutation = useMutation({
        mutationFn: createProject,
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ['projects'] });
          setIsCreateModalOpen(false);
          reset();
        }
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
    createProjectMutation.reset();
    setIsCreateModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsCreateModalOpen(false);
    reset();
  };

  const onSubmit = (data) => {
    createProjectMutation.mutate(data);
  };

  const handleDeleteProject = (projectId) => {
    deleteProjectMutation.mutate(projectId);
  };

  return (
    <div className='Projects p-5'>
      <div className='flex flex-row justify-between items-center w-10/12'>
        <h1 className='project-title'>Projects</h1>
        <button className="btn btn-primary" onClick={handleOpenModal}>Add New Project</button>
      </div>      {projects.isLoading 
        ? <div className="flex flex-col gap-2">
            <div className="skeleton h-20"></div>
            <div className="skeleton h-20"></div>
            <div className="skeleton h-20"></div>
          </div>
        : <ProjectList projects={ projects.data } onDeleteProject={handleDeleteProject}></ProjectList>
      }

      <Modal
        isOpen={isCreateModalOpen}
        onClose={handleCloseModal}
        title="Add New Project"
      >
        <form action="POST" onSubmit={handleSubmit(onSubmit)} className="mt-5">
          <div className='flex flex-col gap-3'>
            {createProjectMutation.isError && (
              <div className="alert alert-error text-sm" role="alert">
                {createProjectMutation.error?.response?.data?.error?.message ||
                  "Failed to create project. Please try again."}
              </div>
            )}
            <label className="input input-bordered flex items-center gap-2">
              Project Title
              <input {...register("title",{required: true})} type="text" className="grow" placeholder="Airost Intranet" required/>
            </label>
            <label className="input input-bordered flex items-center gap-2">
              Description
              <input {...register("description")} type="text" className="grow" placeholder="This project is about....." />
            </label>
            {!users.isLoading && <select
                  {...register("lead", { required: true })}
                  required
                  className="select select-bordered w-full">
                      <option value="">Select a project lead</option>
                      {users.data.map(user => {
                          return (<option key={user._id} value={user._id}>{user.name}</option>);
                      })}
              </select>}
            <button className='btn btn-neutral' type='submit' disabled={createProjectMutation.isPending}>
              {createProjectMutation.isPending ? 'Creating...' : 'Submit'}
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
}

export default Projects;
