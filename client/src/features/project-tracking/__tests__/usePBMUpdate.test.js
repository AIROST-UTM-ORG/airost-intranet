import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import apiClient from '../../../shared/api/client';
import usePBMUpdate from '../hooks/usePBMUpdate';

jest.mock('../../../shared/api/client', () => ({
  __esModule: true,
  default: { put: jest.fn() },
}));

describe('usePBMUpdate', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    jest.spyOn(queryClient, 'invalidateQueries');
    jest.clearAllMocks();
  });

  afterEach(() => queryClient.clear());

  test('sends one task update without client-supplied changedBy and refreshes board and history', async () => {
    apiClient.put.mockResolvedValueOnce({ data: { success: true } });
    const taskUpdate = { task_id: 'task-1', title: 'Updated title' };
    const wrapper = ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePBMUpdate({ projectId: '42' }), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(taskUpdate);
    });

    expect(apiClient.put).toHaveBeenCalledWith('/projects/update', {
      projectId: '42',
      tasks: taskUpdate,
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['projectBoard', '42'],
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['taskHistory', 'task-1'],
    });
    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(2);
  });
});
