import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import apiClient from '../../../shared/api/client';
import Board from '../components/Board';
import { AuthContext } from '../../../context/authContext';

jest.mock('../../../shared/api/client', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));
jest.mock('../../members/hooks/useFetchUsers', () => () => ({ data: [] }));
jest.mock('../../projects/hooks/useGetProjects', () => () => ({
  data: [
    {
      projectId: 42,
      title: 'AIROST Platform',
      members: [
        { userId: 'u-1', role: 'lead', user: { _id: 'u-1', name: 'Lead User' } },
        { userId: 'u-1', role: 'lead', user: { _id: 'u-1', name: 'Lead User' } },
        { userId: 'u-2', role: 'member', user: { _id: 'u-2', name: 'Project Member' } },
        { userId: 'u-3', role: 'member', user: null },
      ],
    },
  ],
}));

jest.mock('../components/Column', () => {
  return function MockColumn({ title, column, cards, projectMembers }) {
    const columnCards = cards.filter((c) => c.column === column);
    return (
      <div
        data-testid={`column-${column}`}
        data-members={JSON.stringify(projectMembers)}
      >
        {title}: {columnCards.length} cards
        <ul>
          {columnCards.map((c) => (
            <li key={c._id}>{c.title}</li>
          ))}
        </ul>
      </div>
    );
  };
});

jest.mock('../components/BurnBarrel', () => {
  return function MockBurnBarrel({ cards }) {
    return <div data-testid="burn-barrel">BurnBarrel: {cards.length} cards</div>;
  };
});

describe('Board component', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });
    jest.clearAllMocks();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const renderBoard = (projectId = '42') => {
    return render(
      <AuthContext.Provider
        value={{
          user: { email: 'admin@airost.com', positions: ['admin'] },
          loading: false,
        }}
      >
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={[`/projects/tracking/${projectId}`]}>
            <Routes>
              <Route path="/projects/tracking/:projectId" element={<Board />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </AuthContext.Provider>
    );
  };

  test('scopes queryKey to ["projectBoard", projectId] and renders fetched cards via useEffect', async () => {
    const mockTasks = [
      { _id: 't-1', title: 'Setup database', column: 'backlog' },
      { _id: 't-2', title: 'Write unit tests', column: 'todo' },
    ];

    apiClient.get.mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          projectId: '42',
          tasks: mockTasks,
        },
      },
    });

    renderBoard('42');

    expect(apiClient.get).toHaveBeenCalledWith('/projects/tracking/42');

    // Verify tasks are synced via useEffect into cards and passed to columns
    await waitFor(() => {
      expect(screen.getByText('Setup database')).toBeInTheDocument();
      expect(screen.getByText('Write unit tests')).toBeInTheDocument();
    });

    // Verify queryKey is scoped in queryClient to ["projectBoard", "42"]
    const scopedQuery = queryClient.getQueryState(['projectBoard', '42']);
    expect(scopedQuery).toBeDefined();
    expect(scopedQuery.status).toBe('success');
    expect(scopedQuery.data).toEqual({
      projectId: '42',
      tasks: mockTasks,
    });

    // Ensure unscoped queryKey ["projectBoard"] does not exist
    expect(queryClient.getQueryState(['projectBoard'])).toBeUndefined();

    // Verify deduplicated valid project members are forwarded to columns
    expect(JSON.parse(screen.getByTestId('column-backlog').dataset.members)).toEqual([
      { _id: 'u-1', name: 'Lead User' },
      { _id: 'u-2', name: 'Project Member' },
    ]);
  });

  test('continues to accept a raw board response', async () => {
    apiClient.get.mockResolvedValueOnce({
      data: {
        projectId: '42',
        tasks: [{ _id: 't-1', title: 'Legacy task', column: 'backlog' }],
      },
    });

    renderBoard('42');

    await waitFor(() => {
      expect(screen.getByText('Legacy task')).toBeInTheDocument();
    });
  });

  test('propagates query errors so TanStack Query enters error state instead of swallowing them', async () => {
    const networkError = new Error('Network failure loading board');
    apiClient.get.mockRejectedValueOnce(networkError);

    renderBoard('42');

    // Wait for the query to transition to error state
    await waitFor(() => {
      const queryState = queryClient.getQueryState(['projectBoard', '42']);
      expect(queryState).toBeDefined();
      expect(queryState.status).toBe('error');
      expect(queryState.error).toEqual(networkError);
    });

    // Ensure unscoped query is not used
    expect(queryClient.getQueryState(['projectBoard'])).toBeUndefined();
  });

  test('updates cards when switching between project boards or cache updates', async () => {
    const project42Tasks = [{ _id: 't-1', title: 'Task 42', column: 'backlog' }];
    apiClient.get.mockResolvedValueOnce({
      data: { projectId: '42', tasks: project42Tasks },
    });

    // Seed cached data for project 43
    const project43Tasks = [{ _id: 't-2', title: 'Task 43', column: 'todo' }];
    queryClient.setQueryData(['projectBoard', '43'], {
      projectId: '43',
      tasks: project43Tasks,
    });

    render(
      <AuthContext.Provider
        value={{
          user: { email: 'admin@airost.com', positions: ['admin'] },
          loading: false,
        }}
      >
        <QueryClientProvider client={queryClient}>
          <MemoryRouter initialEntries={['/projects/tracking/42']}>
            <Link to="/projects/tracking/43">Switch to Project 43</Link>
            <Routes>
              <Route path="/projects/tracking/:projectId" element={<Board />} />
            </Routes>
          </MemoryRouter>
        </QueryClientProvider>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Task 42')).toBeInTheDocument();
    });

    // Navigate to project 43
    fireEvent.click(screen.getByText('Switch to Project 43'));

    // Verify useEffect synced cards from the cached project 43 query data
    await waitFor(() => {
      expect(screen.getByText('Task 43')).toBeInTheDocument();
      expect(screen.queryByText('Task 42')).not.toBeInTheDocument();
    });
  });
});
