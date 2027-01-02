import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import useFetchUsers from '../hooks/useFetchUsers';
import { apiClient } from '../../../shared/api';

const renderWithQuery = (ui) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>
  );
};

const UsersConsumer = ({ params }) => {
  const { data, meta, isLoading, isError, error } = useFetchUsers(params);
  if (isLoading) return <div>Loading...</div>;
  if (isError) {
    return (
      <div data-testid="error">
        {error?.code}: {error?.normalizedMessage || error?.message}
      </div>
    );
  }
  return (
    <div>
      <div data-testid="users">{data?.map((u) => u.name).join(', ')}</div>
      <div data-testid="count">{Array.isArray(data) ? data.length : 'none'}</div>
      <div data-testid="meta">{meta !== undefined ? JSON.stringify(meta) : 'no-meta'}</div>
    </div>
  );
};

describe('useFetchUsers', () => {
  let requestSpy;

  beforeEach(() => {
    requestSpy = jest.spyOn(apiClient, 'request');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('returns data as user array, preserves meta, and forwards params and AbortSignal', async () => {
    const meta = { page: 1, limit: 10, total: 2 };
    requestSpy.mockResolvedValueOnce({
      status: 200,
      data: {
        success: true,
        data: [
          { _id: '1', name: 'Alice' },
          { _id: '2', name: 'Bob' },
        ],
        meta,
      },
    });

    renderWithQuery(<UsersConsumer params={{ page: 1, limit: 10 }} />);

    await waitFor(() => {
      expect(screen.getByTestId('users')).toHaveTextContent('Alice, Bob');
    });

    expect(screen.getByTestId('meta')).toHaveTextContent(JSON.stringify(meta));
    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'GET',
        url: '/user/users',
        params: { page: 1, limit: 10 },
        signal: expect.any(AbortSignal),
      })
    );
  });

  test('handles HTTP 204 No Content as empty user array with undefined meta', async () => {
    requestSpy.mockResolvedValueOnce({
      status: 204,
      data: '',
    });

    renderWithQuery(<UsersConsumer />);

    await waitFor(() => {
      expect(screen.getByTestId('count')).toHaveTextContent('0');
    });

    expect(screen.getByTestId('meta')).toHaveTextContent('no-meta');
  });

  test('surfaces normalized errors cleanly', async () => {
    const err = new Error('Forbidden');
    err.response = {
      status: 403,
      data: { success: false, error: { message: 'Not allowed to list users' } },
    };
    requestSpy.mockRejectedValueOnce(err);

    renderWithQuery(<UsersConsumer />);

    await waitFor(() => {
      expect(screen.getByTestId('error')).toHaveTextContent(
        'FORBIDDEN: Not allowed to list users'
      );
    });
  });
});
