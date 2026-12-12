import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Admin from '../../pages/Admin/Admin';
import apiClient from '../../shared/api/client';

jest.mock('../../hooks/useAuth', () => ({
  __esModule: true,
  default: () => ({
    user: { _id: 'admin-1', name: 'Admin User', positions: ['admin'] },
    loading: false,
  }),
}));

jest.mock('features/documentation/admin', () => ({
  __esModule: true,
  default: () => <div data-testid="mock-admin-docs">Admin Docs</div>,
}));

jest.mock('../../shared/api/client', () => {
  const mockClient = {
    get: jest.fn(),
    post: jest.fn(),
  };
  return {
    __esModule: true,
    default: mockClient,
    apiClient: mockClient,
  };
});

describe('Admin page envelope handling', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders users and handles approveUser + handleSubmit with canonical { success, data } envelopes', async () => {
    const initialUsers = [
      {
        _id: 'u1',
        name: 'Pending Member',
        email: 'pending@example.com',
        positions: ['member'],
        verified: false,
        photoUrl: 'https://example.com/pending.png',
      },
    ];
    const updatedUsers = [{ ...initialUsers[0], verified: true }];

    apiClient.get
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: initialUsers,
          meta: { total: 1 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: updatedUsers,
          meta: { total: 1 },
        },
      });

    apiClient.post
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: { createStatus: 'success' },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: { createStatus: 'success' },
        },
      });

    render(<Admin />);

    await waitFor(() => {
      expect(screen.getByText('Pending Member')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/admin/users/verified', {
        name: 'Pending Member',
        email: 'pending@example.com',
        position: 'member',
      });
      expect(apiClient.get).toHaveBeenCalledTimes(2);
    });

    const nameInput = screen.getByPlaceholderText('Name');
    const emailInput = screen.getByPlaceholderText('Email');
    const positionSelect = screen.getByRole('combobox', { hidden: true });

    fireEvent.change(nameInput, { target: { value: 'New Admin' } });
    fireEvent.change(emailInput, { target: { value: 'newadmin@example.com' } });
    fireEvent.change(positionSelect, { target: { value: 'admin' } });
    fireEvent.submit(nameInput.closest('form'));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/admin/users/verified', {
        name: 'New Admin',
        email: 'newadmin@example.com',
        position: 'admin',
      });
      expect(nameInput.value).toBe('');
      expect(emailInput.value).toBe('');
    });
  });

  test('renders users and handles approveUser with legacy unwrapped responses', async () => {
    const initialUsers = [
      {
        _id: 'u2',
        name: 'Legacy Member',
        email: 'legacy@example.com',
        positions: ['member'],
        verified: false,
        photoUrl: 'https://example.com/pending.png',
      },
    ];
    const updatedUsers = [{ ...initialUsers[0], verified: true }];

    apiClient.get
      .mockResolvedValueOnce({ data: initialUsers })
      .mockResolvedValueOnce({ data: updatedUsers });

    apiClient.post.mockResolvedValueOnce({
      data: { createStatus: 'success' },
    });

    render(<Admin />);

    await waitFor(() => {
      expect(screen.getByText('Legacy Member')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledTimes(2);
    });
  });
});
