/**
 * Unit tests for the ProjectList component.
 *
 * Verifies that:
 * - All project titles are rendered
 * - The Delete button is shown only for admin users
 * - The Delete button triggers the onDeleteProject callback with confirmation
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ProjectList from '../components/ProjectList';
import { AuthContext } from '../../../context/authContext';

// ── Helpers ────────────────────────────────────────────────────────────────────

const sampleProjects = [
  { projectId: 1, title: 'Alpha Project', lead: 'Alice', category: 'Dev' },
  { projectId: 2, title: 'Beta Project', lead: 'Bob', category: 'Design' },
];

const renderProjectList = (authValue, onDeleteProject = jest.fn(), onEditProject = jest.fn()) => {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter>
        <ProjectList projects={sampleProjects} onDeleteProject={onDeleteProject} onEditProject={onEditProject} />
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

// ── Tests ──────────────────────────────────────────────────────────────────────

describe('ProjectList', () => {
  beforeEach(() => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('renders all project titles', () => {
    renderProjectList({ user: { positions: ['member'] } });
    expect(screen.getByText('Alpha Project')).toBeInTheDocument();
    expect(screen.getByText('Beta Project')).toBeInTheDocument();
  });

  test('View actions link to each project details page', () => {
    renderProjectList({ user: { positions: ['admin'] } });
    const viewLinks = screen.getAllByRole('link', { name: 'View' });
    expect(viewLinks[0]).toHaveAttribute(
      'href',
      '/projects/1'
    );
    expect(viewLinks[1]).toHaveAttribute(
      'href',
      '/projects/2'
    );
  });

  test('does NOT show delete buttons for non-admin users', () => {
    renderProjectList({ user: { positions: ['member'] } });
    expect(screen.queryAllByText(/delete project/i).length).toBe(0);
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  test('shows delete buttons for admin users', () => {
    renderProjectList({ user: { positions: ['admin'] } });
    const deleteButtons = screen.getAllByText(/delete project/i);
    expect(deleteButtons.length).toBe(sampleProjects.length);
  });

  test('shows View, Edit, then Delete actions for admins', () => {
    renderProjectList({ user: { positions: [' Admin '] } });
    const viewLink = screen.getAllByRole('link', { name: 'View' })[0];
    const editButton = screen.getAllByRole('button', { name: 'Edit' })[0];
    const deleteButton = screen.getAllByRole('button', { name: 'Delete Project' })[0];

    expect(viewLink).toHaveAttribute('href', '/projects/1');
    expect(viewLink.compareDocumentPosition(editButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(editButton.compareDocumentPosition(deleteButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('opens the edit callback for the selected project', async () => {
    const onEditProject = jest.fn();
    renderProjectList({ user: { positions: ['admin'] } }, jest.fn(), onEditProject);
    await userEvent.click(screen.getAllByRole('button', { name: 'Edit' })[1]);
    expect(onEditProject).toHaveBeenCalledWith(sampleProjects[1]);
  });

  test('calls onDeleteProject with the correct projectId after confirmation', async () => {
    const onDeleteProject = jest.fn();
    renderProjectList({ user: { positions: ['admin'] } }, onDeleteProject);

    const deleteButtons = screen.getAllByText(/delete project/i);
    await userEvent.click(deleteButtons[0]);

    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(onDeleteProject).toHaveBeenCalledWith(sampleProjects[0].projectId);
  });

  test('does NOT call onDeleteProject when user cancels the confirmation dialog', async () => {
    window.confirm.mockReturnValue(false);

    const onDeleteProject = jest.fn();
    renderProjectList({ user: { positions: ['admin'] } }, onDeleteProject);

    const deleteButtons = screen.getAllByText(/delete project/i);
    await userEvent.click(deleteButtons[0]);

    expect(onDeleteProject).not.toHaveBeenCalled();
  });

  test('renders lead information in the project description', () => {
    renderProjectList({ user: { positions: ['member'] } });
    expect(screen.getByText(/lead by alice/i)).toBeInTheDocument();
  });

  test('renders correctly when user is null (unauthenticated)', () => {
    renderProjectList({ user: null });
    expect(screen.getByText('Alpha Project')).toBeInTheDocument();
    expect(screen.queryAllByText(/delete project/i).length).toBe(0);
  });
});
