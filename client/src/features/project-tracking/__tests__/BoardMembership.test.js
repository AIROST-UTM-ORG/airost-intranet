import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import apiClient from '../../../shared/api/client';
import Board from '../components/Board';

jest.mock('../../../shared/api/client', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));
jest.mock('../../members/hooks/useFetchUsers', () => () => ({ data: [] }));
jest.mock('../components/BurnBarrel', () => () => null);
jest.mock('../components/Column', () => ({ column, projectMembers, membershipStatus, refreshMembers }) => {
  if (column !== 'backlog') return null;
  return (
    <div>
      <button onClick={refreshMembers}>Open assignees</button>
      <span data-testid="membership-status">{membershipStatus}</span>
      {membershipStatus === 'ready' && projectMembers.map(member => (
        <span key={member._id}>{member.name}</span>
      ))}
    </div>
  );
});

test('refreshes membership on opening and allows retry after failure without showing stale options', async () => {
  const project = members => ({ projectId: 42, members: members.map(name => ({
    userId: name, user: { _id: name, name },
  })) });
  let resolveRefresh;
  let projectRequests = 0;
  apiClient.get.mockImplementation(path => {
    if (path !== '/projects') return Promise.resolve({ data: { tasks: [] } });
    projectRequests += 1;
    if (projectRequests === 1) return Promise.resolve({ data: [project(['Alice', 'Bob'])] });
    if (projectRequests === 2) return new Promise(resolve => { resolveRefresh = resolve; });
    if (projectRequests === 3) return Promise.reject(new Error('Offline'));
    return Promise.resolve({ data: [project(['Alice'])] });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/projects/42']}>
        <Routes><Route path="/projects/:projectId" element={<Board />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  await waitFor(() => expect(client.getQueryData(['projects'])).toBeDefined());
  fireEvent.click(screen.getByText('Open assignees'));
  expect(screen.getByTestId('membership-status')).toHaveTextContent('loading');
  resolveRefresh({ data: [project(['Alice'])] });
  expect(await screen.findByText('Alice')).toBeInTheDocument();
  expect(screen.queryByText('Bob')).not.toBeInTheDocument();

  act(() => client.setQueryData(['projects'], [project(['Alice', 'Charlie'])]));
  expect(await screen.findByText('Charlie')).toBeInTheDocument();

  fireEvent.click(screen.getByText('Open assignees'));
  await waitFor(() => expect(screen.getByTestId('membership-status')).toHaveTextContent('error'));
  expect(screen.queryByText('Alice')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Open assignees'));
  expect(await screen.findByText('Alice')).toBeInTheDocument();
  view.unmount();
  client.clear();
});
