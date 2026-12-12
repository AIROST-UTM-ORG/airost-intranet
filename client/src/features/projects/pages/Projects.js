import React, { useState } from 'react';
import ProjectList from '../components/ProjectList';
import { useForm } from "react-hook-form";
import { useMutation, useQueryClient } from '@tanstack/react-query';
import useFetchUsers from "../../members/hooks/useFetchUsers";
import useGetProjects from '../hooks/useGetProjects';
import apiClient from '../../../shared/api/client';
import Modal from '../../../shared/components/Dialog/Modal';
import ProjectSnackbar from '../components/ProjectSnackbar';

function Projects() {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [newMemberId, setNewMemberId] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("member");
  const [notification, setNotification] = useState(null);
  const projects = useGetProjects();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    reset,
    watch,
  } = useForm();

  const users = useFetchUsers();
  const availableUsers = Array.isArray(users.data) ? users.data : users.data?.data || [];
  const projectLeadId = watch("lead");
  const leadField = register("lead", { required: true });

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
        onSuccess: () => {
          queryClient.invalidateQueries(['projects']);
          setNotification({
            type: "success",
            message: editingProject ? "Project setup updated successfully." : "Project created successfully.",
          });
          handleCloseModal();
        },
        onError: (error) => {
          setNotification({
            type: "error",
            message: error.response?.data?.error?.message || error.message || "Failed to save project. Please try again.",
          });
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
    setEditingProject(null);
    setSelectedMembers([]);
    setNotification(null);
    reset({ title: "", description: "", lead: "" });
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (project) => {
    const leadMembership = project.members?.find((member) => member.role === "lead");
    setEditingProject(project);
    setSelectedMembers((project.members || [])
      .filter((member) => member.role !== "lead")
      .map(({ userId, role }) => ({ userId: String(userId), role })));
    setNewMemberId("");
    setNewMemberRole("member");
    setNotification(null);
    reset({
      title: project.title || "",
      description: project.description || "",
      lead: String(project.leadId || leadMembership?.userId || ""),
    });
    setIsCreateModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsCreateModalOpen(false);
    setEditingProject(null);
    setSelectedMembers([]);
    setNewMemberId("");
    setNewMemberRole("member");
    reset();
  };

  const onSubmit = (data) => {
    setNotification(null);
    saveProjectMutation.mutate({ ...data, members: selectedMembers });
  };

  const addProjectMember = () => {
    if (!newMemberId || selectedMembers.some(({ userId }) => userId === newMemberId)) return;
    setSelectedMembers((current) => [...current, { userId: newMemberId, role: newMemberRole }]);
    setNewMemberId("");
    setNewMemberRole("member");
  };

  const changeProjectLead = (event, onChange) => {
    const nextLead = event.target.value;
    onChange(event);
    setSelectedMembers((current) => {
      const next = current.filter(({ userId }) => userId !== nextLead);
      if (projectLeadId && projectLeadId !== nextLead && !next.some(({ userId }) => userId === projectLeadId)) {
        next.push({ userId: projectLeadId, role: "member" });
      }
      return next;
    });
  };

  const handleDeleteProject = (projectId) => {
    deleteProjectMutation.mutate(projectId);
  };

  return (
    <div className='p-5'>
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

      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => !saveProjectMutation.isPending && handleCloseModal()}
        closeOnBackdrop={!saveProjectMutation.isPending}
        closeOnEsc={!saveProjectMutation.isPending}
        title={editingProject ? "Edit project setup" : "Add New Project"}
      >
        <form action="POST" onSubmit={handleSubmit(onSubmit)} className="mt-5">
          <div className='flex flex-col gap-3'>
            <label className="input input-bordered flex items-center gap-2">
              Project Title
              <input {...register("title",{required: true})} type="text" className="grow" placeholder="Airost Intranet" required/>
            </label>
            <label className="input input-bordered flex items-center gap-2">
              Description
              <input {...register("description")} type="text" className="grow" placeholder="This project is about....." />
            </label>
            <select
                {...leadField}
                onChange={(event) => changeProjectLead(event, leadField.onChange)}
                aria-label="Project lead"
                required
                className="select select-bordered w-full"
                disabled={users.isLoading || users.isError}
              >
                <option value="">Select a project lead</option>
                {availableUsers.map((user) => <option key={user._id || user.id} value={user._id || user.id}>{user.name}</option>)}
            </select>
            <fieldset className="flex min-w-0 flex-col gap-2 rounded-lg border border-base-300 p-4">
              <legend className="px-1 font-semibold">Select project members</legend>
              {users.isLoading && <p className="text-sm text-gray-500" role="status">Loading members...</p>}
              {users.isError && <p className="alert alert-error text-sm" role="alert">Could not load members. Reopen the form after the member list is available.</p>}
              {!users.isLoading && !users.isError && selectedMembers.length === 0 && (
                <p className="text-sm text-gray-500">No additional members selected.</p>
              )}
              {selectedMembers.map((member) => {
                const user = availableUsers.find((item) => String(item._id || item.id) === member.userId);
                return (
                  <div className="flex items-center justify-between gap-2 border-t border-gray-200 py-2" key={member.userId}>
                    <span className="min-w-0 flex-1 break-words">{user?.name || member.userId}</span>
                    <select
                      aria-label={`Role for ${user?.name || member.userId}`}
                      className="select select-bordered select-sm"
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
                  className="select select-bordered w-full min-w-0 flex-1"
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
                  className="select select-bordered"
                  value={newMemberRole}
                  onChange={(event) => setNewMemberRole(event.target.value)}
                  disabled={users.isLoading || users.isError}
                >
                  <option value="member">Member</option>
                  <option value="advisor">Advisor</option>
                </select>
                <button className="btn btn-outline" type="button" onClick={addProjectMember} disabled={!newMemberId || users.isLoading || users.isError}>Add</button>
              </div>
            </fieldset>
            <button className='btn btn-neutral' type='submit' disabled={saveProjectMutation.isPending || users.isLoading || users.isError}>
              {saveProjectMutation.isPending ? (editingProject ? 'Saving...' : 'Creating...') : (editingProject ? 'Save changes' : 'Submit')}
            </button>
          </div>
        </form>
      </Modal>

      <ProjectSnackbar notification={notification} onDismiss={() => setNotification(null)} />

    </div>
  );
}

export default Projects;
