import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from '../../pages/Dashboard/Dashboard';
import apiClient from '../../shared/api/client';
import useAuth from '../../hooks/useAuth';

jest.mock('../../shared/api/client', () => ({
  __esModule: true,
  default: { patch: jest.fn() },
}));
jest.mock('../../hooks/useAuth', () => jest.fn());

const baseUser = {
  _id: 'user-1',
  name: 'Alice Tan',
  photoUrl: 'https://example.com/alice.png',
  description: 'Initial bio',
  year: '2nd',
  course: 'CS',
  instagramUrl: 'https://instagram.com/alice',
};

describe('Dashboard profile update', () => {
  const setUser = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    apiClient.patch.mockReset();
    useAuth.mockReturnValue({ user: baseUser, setUser });
  });

  const openEditModalAndSubmit = async () => {
    render(<Dashboard />);
    await userEvent.click(screen.getByRole('button', { name: 'Edit Profile' }));
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));
  };

  test('unwraps canonical { success: true, data } response without polluting user state', async () => {
    const updatedUser = {
      ...baseUser,
      description: 'Updated canonical bio',
      year: '3rd',
      course: 'SE',
      instagramUrl: 'https://instagram.com/alice_new',
    };
    apiClient.patch.mockResolvedValueOnce({
      status: 200,
      data: {
        success: true,
        data: updatedUser,
      },
    });

    await openEditModalAndSubmit();

    await waitFor(() => {
      expect(setUser).toHaveBeenCalledWith(expect.any(Function));
    });
    const nextUser = setUser.mock.calls[0][0](baseUser);
    expect(nextUser).toEqual(updatedUser);
    expect(nextUser).not.toHaveProperty('success');
    expect(nextUser).not.toHaveProperty('data');
    expect(screen.getByText('Updated canonical bio')).toBeInTheDocument();
    expect(screen.getByText('3rd year SE student')).toBeInTheDocument();
    expect(screen.getByText('Instagram: https://instagram.com/alice_new')).toBeInTheDocument();
  });

  test('handles legacy raw PATCH response without polluting user state', async () => {
    const updatedUser = {
      ...baseUser,
      description: 'Updated legacy bio',
      year: '4th',
      course: 'AI',
      instagramUrl: 'https://instagram.com/alice_legacy',
    };
    apiClient.patch.mockResolvedValueOnce({
      status: 200,
      data: updatedUser,
    });

    await openEditModalAndSubmit();

    await waitFor(() => {
      expect(setUser).toHaveBeenCalledWith(expect.any(Function));
    });
    const nextUser = setUser.mock.calls[0][0](baseUser);
    expect(nextUser).toEqual(updatedUser);
    expect(nextUser).not.toHaveProperty('success');
    expect(nextUser).not.toHaveProperty('data');
    expect(screen.getByText('Updated legacy bio')).toBeInTheDocument();
    expect(screen.getByText('4th year AI student')).toBeInTheDocument();
    expect(screen.getByText('Instagram: https://instagram.com/alice_legacy')).toBeInTheDocument();
  });

  test('displays error and skips state update when 200 response has { success: false }', async () => {
    apiClient.patch.mockResolvedValueOnce({
      status: 200,
      data: {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Dashboard envelope rejected.' },
      },
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await openEditModalAndSubmit();

    expect(await screen.findByText('Dashboard envelope rejected.')).toBeInTheDocument();
    expect(setUser).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test.each([
    [
      'uses error.normalizedMessage when available',
      {
        normalizedMessage: 'Normalized dashboard error.',
        response: {
          data: {
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Raw error.' },
          },
        },
      },
      'Normalized dashboard error.',
    ],
    [
      'extracts message from canonical { success: false, error: { code, message } } envelope',
      {
        response: {
          data: {
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Invalid Instagram URL.' },
          },
        },
      },
      'Invalid Instagram URL.',
    ],
    [
      'falls back to default string when canonical error object has no message',
      {
        response: {
          data: {
            success: false,
            error: { code: 'INTERNAL_ERROR' },
          },
        },
      },
      'Failed to update profile.',
    ],
    [
      'uses legacy string error field when present',
      {
        response: {
          data: {
            error: 'Legacy string error.',
          },
        },
      },
      'Legacy string error.',
    ],
    [
      'falls back to default message when error has no string message',
      {},
      'Failed to update profile.',
    ],
  ])('%s', async (_description, error, expectedMessage) => {
    apiClient.patch.mockRejectedValueOnce(error);
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await openEditModalAndSubmit();

    expect(await screen.findByText(expectedMessage)).toBeInTheDocument();
    expect(setUser).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
