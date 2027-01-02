import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import store from '../../../app/store';
import CardDetailsModal from '../components/CardDetailsModal';

jest.mock('../../members/hooks/useFetchUsers', () => () => ({
  data: [
    { _id: 'user-1', name: 'Alex Member' },
    { _id: 'user-2', name: 'Outside Member' },
  ],
}));

describe('CardDetailsModal task updates', () => {
  const projectMembers = [{ _id: 'user-1', name: 'Alex Member' }];
  const card = {
    _id: 'card-1',
    task_id: 'task-1',
    title: 'Old title',
    description: 'Old description',
    priority: 'low',
    assignee: 'user-1',
    assigneeDisplay: 'Alex Member',
  };
  let onTaskUpdate;

  beforeEach(() => {
    onTaskUpdate = jest.fn();
  });

  const renderModal = (overrides = {}, members = projectMembers, membershipStatus = 'ready') =>
    render(
      <Provider store={store}>
        <CardDetailsModal
          card={{ ...card, ...overrides }}
          onTaskUpdate={onTaskUpdate}
          projectMembers={members}
          membershipStatus={membershipStatus}
        />
      </Provider>
    );

  test('saves a title change', () => {
    renderModal();
    fireEvent.click(screen.getByText('Old title'));
    const input = screen.getByDisplayValue('Old title');
    fireEvent.change(input, { target: { value: 'New title' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onTaskUpdate).toHaveBeenCalledWith('title', 'New title');
  });

  test('saves a description change', () => {
    renderModal();
    fireEvent.click(screen.getByText('Old description'));
    const input = screen.getByDisplayValue('Old description');
    fireEvent.change(input, { target: { value: 'New description' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onTaskUpdate).toHaveBeenCalledWith('description', 'New description');
  });

  test('saves a priority change', () => {
    renderModal();
    fireEvent.click(screen.getByText('Low'));
    fireEvent.change(screen.getByLabelText('Task priority'), { target: { value: 'high' } });

    expect(onTaskUpdate).toHaveBeenCalledWith('priority', 'high');
  });

  test('assigns a user', async () => {
    renderModal({ assignee: null, assigneeDisplay: '' });
    fireEvent.click(screen.getByText('Unassigned'));
    await act(async () => fireEvent.change(screen.getByLabelText('Task assignee'), { target: { value: 'user-1' } }));

    expect(onTaskUpdate).toHaveBeenCalledWith('assignee', 'user-1');
  });

  test('unassigns a user', async () => {
    renderModal();
    fireEvent.click(screen.getByText('Alex Member'));
    await act(async () => fireEvent.change(screen.getByLabelText('Task assignee'), { target: { value: '' } }));

    expect(onTaskUpdate).toHaveBeenCalledWith('assignee', null);
  });

  test('saves a startDate and dueDate change', async () => {
    renderModal({ startDate: '2099-01-01', dueDate: '2099-01-10' });

    fireEvent.click(screen.getByText('1 Jan 2099'));
    await act(async () => fireEvent.change(screen.getByPlaceholderText('Start date (YYYY-MM-DD)'), {
      target: { value: '2099-01-03' },
    }));
    expect(onTaskUpdate).toHaveBeenCalledWith('startDate', '2099-01-03');

    fireEvent.click(screen.getByText('10 Jan 2099'));
    await act(async () => fireEvent.change(screen.getByPlaceholderText('Due date (YYYY-MM-DD)'), {
      target: { value: '2099-01-12' },
    }));
    expect(onTaskUpdate).toHaveBeenCalledWith('dueDate', '2099-01-12');
  });

  test('allows correcting startDate to a past date and prevents setting startDate after dueDate', async () => {
    renderModal({ startDate: '2099-01-01', dueDate: '2099-01-10' });

    fireEvent.click(screen.getByText('1 Jan 2099'));
    fireEvent.change(screen.getByPlaceholderText('Start date (YYYY-MM-DD)'), {
      target: { value: '2099-01-15' },
    });

    expect(onTaskUpdate).not.toHaveBeenCalled();
    expect(screen.getByText('Start date cannot be after due date.')).toBeInTheDocument();

    await act(async () => fireEvent.change(screen.getByPlaceholderText('Start date (YYYY-MM-DD)'), {
      target: { value: '2020-01-01' },
    }));
    expect(onTaskUpdate).toHaveBeenCalledWith('startDate', '2020-01-01');
  });

  test('lists only project members and Unassigned in the assignee dropdown', () => {
    renderModal({ assignee: null, assigneeDisplay: '' });
    fireEvent.click(screen.getByText('Unassigned'));

    const options = Array.from(screen.getByLabelText('Task assignee').options).map(
      (option) => option.textContent
    );
    expect(options).toEqual(['Unassigned', 'Alex Member']);
  });

  test('allows clearing an existing non-member assignment without offering it for selection', async () => {
    renderModal({ assignee: 'user-2', assigneeDisplay: 'Outside Member' });
    fireEvent.click(screen.getByText('Outside Member'));

    const select = screen.getByLabelText('Task assignee');
    const options = Array.from(select.options).map((option) => option.textContent);
    expect(select.value).toBe('__current_assignee__');
    expect(options).toEqual(['Current assignee (outside project)', 'Unassigned', 'Alex Member']);
    expect(select.selectedOptions[0].disabled).toBe(true);
    await act(async () => fireEvent.change(select, { target: { value: '' } }));
    expect(onTaskUpdate).toHaveBeenCalledWith('assignee', null);
  });

  test('keeps the previous assignee and reports a rejected update', async () => {
    let rejectSave;
    onTaskUpdate.mockReturnValueOnce(new Promise((_, reject) => { rejectSave = reject; }));
    renderModal({}, [...projectMembers, { _id: 'user-3', name: 'Sam Member' }]);
    screen.getByText('Old title').closest('dialog').setAttribute('open', '');
    fireEvent.click(screen.getByText('Alex Member'));
    fireEvent.change(screen.getByLabelText('Task assignee'), { target: { value: 'user-3' } });
    expect(screen.getByRole('status')).toHaveTextContent('Saving assignee');
    expect(screen.getByLabelText('Task assignee')).toBeDisabled();

    await act(async () => rejectSave({ response: { data: { error: { message: 'Member was removed.' } } } }));
    expect(screen.getByRole('alert')).toHaveTextContent('Member was removed.');
    expect(screen.getByLabelText('Task assignee')).toHaveValue('user-1');
    expect(screen.getByLabelText('Task assignee')).toBeEnabled();
  });

  test.each(['loading', 'error'])('allows clearing an assignee while membership is %s', async (status) => {
    renderModal({}, [...projectMembers, { _id: 'user-3', name: 'Sam Member' }], status);
    fireEvent.click(screen.getByText('Alex Member'));
    const select = screen.getByLabelText('Task assignee');
    expect(Array.from(select.options).find(option => option.value === 'user-3')).toBeDisabled();
    expect(Array.from(select.options).find(option => option.value === '')).toBeEnabled();
    await act(async () => fireEvent.change(select, { target: { value: '' } }));
    expect(onTaskUpdate).toHaveBeenCalledWith('assignee', null);
  });
});
