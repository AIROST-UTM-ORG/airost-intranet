import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Projects from '../pages/Projects';
import apiClient from '../../../shared/api/client';

jest.mock('../../../shared/api/client', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    delete: jest.fn(),
  },
}));
jest.mock('../../members/hooks/useFetchUsers', () => () => ({
  isLoading: false,
  data: [{ _id: 'lead-1', name: 'Project Lead' }],
}));
jest.mock('../hooks/useGetProjects', () => () => ({ data: [] }));
jest.mock('../components/ProjectList', () => () => <div>Project list</div>);

describe('Projects creation modal', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    jest.clearAllMocks();
  });

  afterEach(() => queryClient.clear());

  const renderProjects = () => render(
    <QueryClientProvider client={queryClient}>
      <Projects />
    </QueryClientProvider>
  );

  const openAndFillForm = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Add New Project' }));
    fireEvent.change(screen.getByPlaceholderText('Airost Intranet'), {
      target: { value: 'New project' },
    });
    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'lead-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  };

  test('keeps the modal open with an error when creation fails', async () => {
    apiClient.post.mockRejectedValueOnce({
      response: { data: { error: { message: 'Project title is already used.' } } },
    });
    renderProjects();

    openAndFillForm();

    expect(await screen.findByRole('alert')).toHaveTextContent('Project title is already used.');
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    expect(screen.getByDisplayValue('New project')).toBeInTheDocument();
  });

  test('closes the modal and refreshes projects after creation succeeds', async () => {
    let resolveCreate;
    apiClient.post.mockReturnValueOnce(new Promise((resolve) => {
      resolveCreate = resolve;
    }));
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');
    renderProjects();

    openAndFillForm();
    expect(screen.getByRole('dialog')).toHaveAttribute('open');
    await waitFor(() => expect(apiClient.post).toHaveBeenCalledTimes(1));

    await act(async () => {
      resolveCreate({ data: { success: true } });
    });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['projects'] });
  });
});
