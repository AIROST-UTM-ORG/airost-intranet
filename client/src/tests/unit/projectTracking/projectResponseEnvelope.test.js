import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import apiClient from '../../../shared/api/client';
import useGetProjects from '../../../pages/Projects/hooks/useGetProjects';
import useTaskHistory from '../../../pages/ProjectTracking/hooks/useTaskHistory';

jest.mock('../../../shared/api/client', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
  },
}));

describe('project API response envelopes', () => {
  let queryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    jest.clearAllMocks();
  });

  afterEach(() => {
    queryClient.clear();
  });

  const createWrapper = () => ({ children }) => (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );

  test.each([
    ['wrapped', { data: { success: true, data: [{ projectId: 42 }] } }],
    ['raw', { data: [{ projectId: 42 }] }],
  ])('useGetProjects handles %s responses', async (_shape, response) => {
    apiClient.get.mockResolvedValueOnce(response);

    const { result } = renderHook(() => useGetProjects(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.data).toEqual([{ projectId: 42 }]);
    });
  });

  test.each([
    ['wrapped', { data: { success: true, data: [{ _id: 'history-1' }] } }],
    ['raw', { data: [{ _id: 'history-1' }] }],
  ])('useTaskHistory handles %s responses', async (_shape, response) => {
    apiClient.get.mockResolvedValueOnce(response);

    const { result } = renderHook(() => useTaskHistory('task-1'), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.data).toEqual([{ _id: 'history-1' }]);
    });
  });
});
