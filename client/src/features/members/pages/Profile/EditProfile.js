import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import apiClient from '../../../../shared/api/client.js';
import useAuth from '../../../../hooks/useAuth.js';
import EditProfileForm from '../../components/Profile/EditProfileForm.js';
import { makeSquarePhoto } from '../../utils/photo.js';
import { getInitialForm } from '../../utils/profileForm.js';
import { getSocialErrors } from '../../utils/socialUrl.js';

const getNonEmptyString = (value) =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

const unwrapUserResponse = (payload) => {
  if (
    payload &&
    typeof payload === 'object' &&
    !Array.isArray(payload) &&
    'success' in payload
  ) {
    if (payload.success !== true) {
      const errorMessage =
        getNonEmptyString(
          typeof payload.error === 'string' ? payload.error : payload.error?.message
        ) ||
        getNonEmptyString(payload.message) ||
        'Your profile could not be saved.';
      throw new Error(errorMessage);
    }
    return payload.data;
  }
  return payload;
};

const getErrorMessage = (error, fallback) => {
  const data = error?.response?.data;
  const nestedError =
    typeof data?.error === 'string' ? data.error : data?.error?.message;

  return (
    getNonEmptyString(error?.normalizedMessage) ||
    getNonEmptyString(data?.message) ||
    getNonEmptyString(nestedError) ||
    getNonEmptyString(error?.message) ||
    fallback
  );
};

const EditProfile = () => {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => getInitialForm(user));
  const [projects, setProjects] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const socialErrors = getSocialErrors(form);
  const hasSocialErrors = Object.values(socialErrors).some(Boolean);

  useEffect(() => {
    setForm(getInitialForm(user));
  }, [user]);

  useEffect(() => {
    apiClient.get('/projects')
      .then((response) => {
        const projectsData = response.data.data ?? response.data;
        setProjects(Array.isArray(projectsData) ? projectsData : []);
      })
      .catch(() => setProjects([]));
  }, []);

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrorMessage('');
  };

  const toggleFeaturedProject = (projectId) => {
    setForm((current) => ({
      ...current,
      featuredProjectIds: current.featuredProjectIds.includes(projectId)
        ? current.featuredProjectIds.filter((id) => id !== projectId)
        : [...current.featuredProjectIds, projectId],
    }));
  };

  const handlePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Choose an image file to upload.');
      event.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMessage('Choose an image smaller than 10 MB.');
      event.target.value = '';
      return;
    }

    setErrorMessage('');
    try {
      const photo = await makeSquarePhoto(file);
      setForm((current) => ({ ...current, photoUrl: photo }));
    } catch (error) {
      setErrorMessage(error.message);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (hasSocialErrors) {
      setErrorMessage('Correct the highlighted social links before saving.');
      return;
    }
    const userId = user?._id || user?.id;
    if (!userId) {
      setErrorMessage('Your account could not be identified. Refresh the page and try again.');
      return;
    }
    if (!form.name.trim()) {
      setErrorMessage('Enter your name before saving.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      year: form.year.trim(),
      course: form.course.trim(),
      origin: { country: form.country.trim(), state: form.state.trim() },
      instagramUrl: form.instagramUrl.trim(),
      linkedinUrl: form.linkedinUrl.trim(),
      githubUrl: form.githubUrl.trim(),
      description: form.description.trim(),
      photoUrl: form.photoUrl,
      featuredProjectIds: form.featuredProjectIds,
    };

    setIsSaving(true);
    setErrorMessage('');
    try {
      const response = await apiClient.patch(`/user/${userId}`, payload);
      const updatedUser = unwrapUserResponse(response.data);
      if (updatedUser && typeof updatedUser === 'object' && !Array.isArray(updatedUser)) {
        setUser((current) => ({ ...current, ...updatedUser }));
      }
      await queryClient.invalidateQueries({ queryKey: ['users'] });
      navigate('/profile');
    } catch (error) {
      console.error('Error updating user profile:', error);
      setErrorMessage(getErrorMessage(error, 'Your profile could not be saved.'));
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return <main className="profile-page"><div className="profile-state" role="status">Loading profile...</div></main>;
  }

  return (
    <EditProfileForm
      form={form}
      errorMessage={errorMessage}
      socialErrors={socialErrors}
      hasSocialErrors={hasSocialErrors}
      isSaving={isSaving}
      onBack={() => navigate('/profile')}
      onSubmit={handleSubmit}
      onFieldChange={updateField}
      onProjectToggle={toggleFeaturedProject}
      onPhotoChange={handlePhotoChange}
      projects={projects}
    />
  );
};

export default EditProfile;
