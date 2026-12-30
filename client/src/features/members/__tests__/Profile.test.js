import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Profile from '../pages/Profile/Profile';
import EditProfile from '../pages/Profile/EditProfile';
import { apiClient } from '../../../shared/api';
import useAuth from '../../../hooks/useAuth';
import useFetchUsers from '../hooks/useFetchUsers';
import { makeSquarePhoto } from '../utils/photo';

jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: jest.fn(),
}));
jest.mock('../../../hooks/useAuth', () => jest.fn());
jest.mock('../hooks/useFetchUsers', () => jest.fn());
jest.mock('../utils/photo', () => ({
  makeSquarePhoto: jest.fn(),
}));

const featuredProjects = [
  { _id: 'project-1', title: 'Airost Portal', description: 'A community portal.', lead: 'Jess' },
  { _id: 'project-2', title: 'Analytics App', description: 'A data dashboard.', lead: 'Ben' },
];

const member = {
  _id: 'member-1',
  name: 'Alice Tan',
  email: 'alice@example.com',
  positions: ['Developer', '', ' '],
  year: 'Year 2',
  course: 'Computer Science',
  origin: { state: 'Selangor', country: 'Malaysia' },
  description: 'Building helpful technology.',
  instagramUrl: 'https://instagram.com/alice',
  githubUrl: 'https://github.com/alice',
  linkedinUrl: 'https://linkedin.com/in/alice',
  featuredProjectIds: featuredProjects,
};

const renderProfileRoutes = (initialEntry = '/profile', state) => render(
  <MemoryRouter initialEntries={[{ pathname: initialEntry, state }]}>
    <Routes>
      <Route path="/profile" element={<Profile isCurrentUser />} />
      <Route path="/profile/edit" element={<EditProfile />} />
      <Route path="/members" element={<h1>Member directory</h1>} />
      <Route path="/members/:email" element={<Profile />} />
    </Routes>
  </MemoryRouter>,
);

describe('Member profile', () => {
  const setUser = jest.fn();
  const invalidateQueries = jest.fn();
  let getSpy;
  let requestSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    getSpy = jest.spyOn(apiClient, 'get').mockReturnValue(new Promise(() => {}));
    requestSpy = jest.spyOn(apiClient, 'request');
    useAuth.mockReturnValue({ user: member, setUser });
    useFetchUsers.mockReturnValue({ data: [member] });
    invalidateQueries.mockResolvedValue(undefined);
    useQueryClient.mockReturnValue({ invalidateQueries });
  });

  afterEach(() => {
    getSpy.mockRestore();
    requestSpy.mockRestore();
  });

  test('renders profile details, social links, location, and featured project', () => {
    useAuth.mockReturnValue({ user: { ...member, email: 'viewer@example.com' }, setUser });
    renderProfileRoutes('/members/alice%40example.com');

    expect(screen.getByRole('button', { name: 'Back to members' })).toBeInTheDocument();
    // eslint-disable-next-line testing-library/no-node-access
    expect(screen.getByRole('button', { name: 'Back to members' }).parentElement)
      .toContainElement(screen.getByRole('combobox', { name: 'Search other club members' }));
    expect(screen.getByRole('heading', { name: 'Alice Tan' })).toBeInTheDocument();
    expect(screen.getByText('Building helpful technology.')).toBeInTheDocument();
    expect(screen.getAllByText('Selangor, Malaysia')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /alice@example.com/i })).toHaveAttribute(
      'href',
      'mailto:alice@example.com',
    );
    expect(screen.getByRole('link', { name: 'Instagram' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/alice',
    );
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/alice',
    );
    expect(screen.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/alice',
    );
    expect(screen.getByText('Developer')).toBeInTheDocument();
    expect(screen.queryByText('  ')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Airost Portal' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Analytics App' })).toBeInTheDocument();
    expect(screen.getByText('Jess')).toBeInTheDocument();
    expect(screen.getByText('Ben')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit profile' })).not.toBeInTheDocument();
  });

  test('returns to the member directory from a member profile', async () => {
    renderProfileRoutes('/members/alice%40example.com');

    await userEvent.click(screen.getByRole('button', { name: 'Back to members' }));

    expect(await screen.findByRole('heading', { name: 'Member directory' })).toBeInTheDocument();
  });

  test('does not show the directory back button on the current user profile', () => {
    renderProfileRoutes('/profile');

    expect(screen.queryByRole('button', { name: 'Back to members' })).not.toBeInTheDocument();
  });

  test('shows loading, missing-profile, and fetch-error states', () => {
    useAuth.mockReturnValue({ user: null, setUser });
    useFetchUsers.mockReturnValue({ data: [], isLoading: true });
    const { unmount } = renderProfileRoutes('/profile');
    expect(screen.getByRole('status')).toHaveTextContent('Loading profile...');
    unmount();

    useAuth.mockReturnValue({ user: member, setUser });
    useFetchUsers.mockReturnValue({ data: [] });
    const view = renderProfileRoutes('/members/missing%40example.com');
    expect(screen.getByRole('status')).toHaveTextContent('This member profile was not found.');
    view.unmount();

    useFetchUsers.mockReturnValue({ data: [], isError: true });
    renderProfileRoutes('/members/missing%40example.com');
    expect(screen.getByRole('alert')).toHaveTextContent('The profile could not be loaded.');
  });

  test('returns to the member directory from a missing-profile state', async () => {
    useFetchUsers.mockReturnValue({ data: [] });
    renderProfileRoutes('/members/missing%40example.com');

    await userEvent.click(screen.getByRole('button', { name: 'Back to members' }));

    expect(await screen.findByRole('heading', { name: 'Member directory' })).toBeInTheDocument();
  });

  test('uses the member passed through navigation state while users are loading', () => {
    useFetchUsers.mockReturnValue({ isLoading: true });
    renderProfileRoutes('/members/alice%40example.com', { member });

    expect(screen.getByRole('heading', { name: 'Alice Tan' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('navigates to a matching member profile only after selecting a search result', async () => {
    const otherMember = { name: 'Alex Lee', email: 'alex@example.com' };
    useFetchUsers.mockReturnValue({ data: [member, otherMember] });
    renderProfileRoutes('/members/alice%40example.com');
    const search = screen.getByRole('combobox', { name: 'Search other club members' });

    await userEvent.type(search, 'alex');
    expect(screen.getByRole('heading', { name: 'Alice Tan' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Alex Lee/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('option', { name: /Alex Lee/ }));

    expect(await screen.findByRole('heading', { name: 'Alex Lee' })).toBeInTheDocument();
  });

  test('edits and saves the current profile, updates auth state, and returns to profile', async () => {
    useAuth.mockReturnValue({
      user: { ...member, featuredProjectIds: [featuredProjects[0]] },
      setUser,
    });
    getSpy.mockResolvedValueOnce({ data: featuredProjects });
    requestSpy.mockResolvedValueOnce({
      status: 200,
      data: {
        success: true,
        data: { ...member, name: 'Alice Tan Updated' },
      },
    });
    renderProfileRoutes('/profile');

    await userEvent.click(screen.getByRole('button', { name: 'Edit profile' }));
    expect(screen.getByRole('heading', { name: 'Edit profile' })).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Name'), ' Alice Tan Updated ');
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Analytics App' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(setUser).toHaveBeenCalledWith(expect.any(Function));
    });
    expect(requestSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'PATCH',
        url: '/user/member-1',
        data: expect.objectContaining({
          name: 'Alice Tan Updated',
          featuredProjectIds: ['project-1', 'project-2'],
          origin: { state: 'Selangor', country: 'Malaysia' },
          instagramUrl: 'https://instagram.com/alice',
        }),
      }),
    );
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['users'] });
    expect(setUser.mock.calls[0][0](member)).toEqual({
      ...member,
      name: 'Alice Tan Updated',
    });
    expect(await screen.findByRole('heading', { name: 'Alice Tan' })).toBeInTheDocument();
  });

  test('unwraps canonical { success: true, data } responses without polluting user state', async () => {
    const updatedMember = { ...member, name: 'Alice Canonical' };
    requestSpy.mockResolvedValueOnce({
      status: 200,
      data: {
        success: true,
        data: updatedMember,
      },
    });
    renderProfileRoutes('/profile/edit');

    await userEvent.clear(screen.getByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Name'), 'Alice Canonical');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(setUser).toHaveBeenCalledWith(expect.any(Function));
    });
    const nextUser = setUser.mock.calls[0][0](member);
    expect(nextUser).toEqual(updatedMember);
    expect(nextUser).not.toHaveProperty('success');
    expect(nextUser).not.toHaveProperty('data');
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['users'] });
    expect(await screen.findByRole('heading', { name: 'Alice Tan' })).toBeInTheDocument();
  });

  test.each([
    ['null data', { status: 200, data: { success: true, data: null } }],
    ['undefined data', { status: 200, data: { success: true, data: undefined } }],
    ['array data', { status: 200, data: { success: true, data: [member] } }],
    ['primitive data', { status: 200, data: { success: true, data: 'invalid' } }],
    ['object missing _id and id', { status: 200, data: { success: true, data: { name: 'Alice' } } }],
    ['object with blank id', { status: 200, data: { success: true, data: { id: '   ', name: 'Alice' } } }],
  ])('rejects invalid successful profile payload (%s) without updating state or navigating', async (_label, response) => {
    requestSpy.mockResolvedValueOnce(response);
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid profile response.');
    expect(screen.getByRole('heading', { name: 'Edit profile' })).toBeInTheDocument();
    expect(setUser).not.toHaveBeenCalled();
    expect(invalidateQueries).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test('displays error and skips state updates when a 200 response contains a { success: false } envelope', async () => {
    requestSpy.mockResolvedValueOnce({
      status: 200,
      data: {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Profile envelope rejected.' },
      },
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Profile envelope rejected.');
    expect(screen.getByRole('heading', { name: 'Edit profile' })).toBeInTheDocument();
    expect(setUser).not.toHaveBeenCalled();
    expect(invalidateQueries).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test('displays error and skips state updates when a 200 response is malformed', async () => {
    requestSpy.mockResolvedValueOnce({
      status: 200,
      data: { name: 'Unwrapped payload' },
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/Malformed API response/i);
    expect(screen.getByRole('heading', { name: 'Edit profile' })).toBeInTheDocument();
    expect(setUser).not.toHaveBeenCalled();
    expect(invalidateQueries).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test('displays the API error when saving fails', async () => {
    requestSpy.mockRejectedValueOnce({
      response: { data: { message: 'Profile update rejected.' } },
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Profile update rejected.');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
    expect(invalidateQueries).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test.each([
    ['Instagram', 'https://www.linkedin.com/in/alice'],
    ['LinkedIn', 'https:leehom.com'],
    ['GitHub', 'https://leehom.com'],
  ])('warns and blocks saving an invalid %s link', async (label, value) => {
    renderProfileRoutes('/profile/edit');

    const input = screen.getByLabelText(label);
    await userEvent.clear(input);
    await userEvent.type(input, value);

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/HTTPS|valid .* link/i)).toBeInTheDocument();
    const saveButton = screen.getByRole('button', { name: 'Save changes' });
    expect(saveButton).toBeDisabled();

    // eslint-disable-next-line testing-library/no-node-access
    fireEvent.submit(saveButton.closest('form'));
    expect(requestSpy).not.toHaveBeenCalled();
    expect(screen.getByText('Correct the highlighted social links before saving.')).toBeInTheDocument();
  });

  test.each([
    [
      'uses error.normalizedMessage when no response error message is present',
      {
        normalizedMessage: 'Normalized profile error.',
      },
      'Normalized profile error.',
    ],
    [
      'extracts message from canonical { success: false, error: { code, message } } envelope',
      {
        response: {
          data: {
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Canonical profile error.' },
          },
        },
      },
      'Canonical profile error.',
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
      'Your profile could not be saved.',
    ],
    [
      'uses the API error field when no API message is provided',
      { response: { data: { error: 'API error field.' } } },
      'API error field.',
    ],
    [
      'uses the thrown error message when no API error is provided',
      new Error('Network request failed.'),
      'Network request failed.',
    ],
    [
      'uses a fallback message when the error has no message',
      {},
      'Your profile could not be saved.',
    ],
  ])('%s', async (_description, error, expectedMessage) => {
    requestSpy.mockRejectedValueOnce(error);
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(expectedMessage);
    consoleError.mockRestore();
  });

  test('shows edit-profile loading state when the account has not loaded', () => {
    useAuth.mockReturnValue({ user: null, setUser });
    renderProfileRoutes('/profile/edit');

    expect(screen.getByRole('status')).toHaveTextContent('Loading profile...');
  });

  test('does not upload when no file is selected', () => {
    renderProfileRoutes('/profile/edit');

    fireEvent.change(screen.getByLabelText(/Upload image/i), { target: { files: [] } });

    expect(makeSquarePhoto).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('rejects unsupported profile image files', () => {
    renderProfileRoutes('/profile/edit');
    const fileInput = screen.getByLabelText(/Upload image/i);
    const invalidFile = new File(['text'], 'notes.txt', { type: 'text/plain' });

    fireEvent.change(fileInput, { target: { files: [invalidFile] } });

    expect(screen.getByRole('alert')).toHaveTextContent('Choose an image file to upload.');
    expect(requestSpy).not.toHaveBeenCalled();
  });

  test('rejects profile image files larger than 10 MB', () => {
    renderProfileRoutes('/profile/edit');
    const oversizedFile = new File(['image'], 'large.png', { type: 'image/png' });
    Object.defineProperty(oversizedFile, 'size', { value: 10 * 1024 * 1024 + 1 });

    fireEvent.change(screen.getByLabelText(/Upload image/i), {
      target: { files: [oversizedFile] },
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Choose an image smaller than 10 MB.');
    expect(makeSquarePhoto).not.toHaveBeenCalled();
  });

  test('processes a supported image and shows its preview', async () => {
    makeSquarePhoto.mockResolvedValue('data:image/jpeg;base64,photo');
    renderProfileRoutes('/profile/edit');
    const imageFile = new File(['image'], 'avatar.png', { type: 'image/png' });

    fireEvent.change(screen.getByLabelText(/Upload image/i), {
      target: { files: [imageFile] },
    });

    expect(await screen.findByAltText('Profile preview')).toHaveAttribute(
      'src',
      'data:image/jpeg;base64,photo',
    );
    expect(makeSquarePhoto).toHaveBeenCalledWith(imageFile);
  });

  test('displays image-processing errors', async () => {
    makeSquarePhoto.mockRejectedValue(new Error('Image processing failed.'));
    renderProfileRoutes('/profile/edit');
    const imageFile = new File(['image'], 'avatar.png', { type: 'image/png' });

    fireEvent.change(screen.getByLabelText(/Upload image/i), {
      target: { files: [imageFile] },
    });

    expect(await screen.findByRole('alert')).toHaveTextContent('Image processing failed.');
  });

  test('requires an identifiable user and a non-empty name before saving', async () => {
    useAuth.mockReturnValue({ user: { name: 'Alice Tan' }, setUser });
    const { unmount } = renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Your account could not be identified.');
    expect(requestSpy).not.toHaveBeenCalled();
    unmount();

    useAuth.mockReturnValue({ user: { ...member, name: '   ' }, setUser });
    renderProfileRoutes('/profile/edit');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter your name before saving.');
    expect(requestSpy).not.toHaveBeenCalled();
  });

  test('clears all featured projects when saving an empty selection', async () => {
    useAuth.mockReturnValue({
      user: { ...member, featuredProjectIds: [] },
      setUser,
    });
    requestSpy.mockResolvedValueOnce({ status: 200, data: { success: true, data: member } });
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          url: '/user/member-1',
          data: expect.objectContaining({ featuredProjectIds: [] }),
        }),
      );
    });
  });

  test('saves when the account uses the id field instead of _id', async () => {
    useAuth.mockReturnValue({
      user: { ...member, _id: undefined, id: 'fallback-id' },
      setUser,
    });
    requestSpy.mockResolvedValueOnce({ status: 200, data: { success: true, data: member } });
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(requestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'PATCH',
          url: '/user/fallback-id',
          data: expect.any(Object),
        }),
      );
    });
  });

  test('returns to the profile when the cancel button is clicked', async () => {
    renderProfileRoutes('/profile/edit');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByRole('heading', { name: 'Alice Tan' })).toBeInTheDocument();
  });

  test('renders a fallback project state when no featured project exists', () => {
    useAuth.mockReturnValue({ user: { ...member, featuredProjectIds: [] }, setUser });
    renderProfileRoutes('/profile');

    const projectPanel = screen.getByRole('complementary', { name: 'Project' });
    expect(within(projectPanel).getByText('No featured project has been added to this profile.')).toBeInTheDocument();
  });
});
