import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import store from '../../../app/store';
import CardDetailsModal from '../components/CardDetailsModal';

jest.mock('../../members/hooks/useFetchUsers', () => () => ({
  data: [{ _id: 'user-1', name: 'Alex Member' }],
}));

describe('CardDetailsModal task updates', () => {
  const card = {
    _id: 'card-1',
    task_id: 'task-1',
    title: 'Old title',
    description: 'Old description',
    dueDate: '2025-01-05',
    priority: 'low',
    assignee: 'user-1',
    assigneeDisplay: 'Alex Member',
  };
  let onTaskUpdate;

  beforeEach(() => {
    onTaskUpdate = jest.fn();
  });

  const renderModal = (overrides = {}) =>
    render(
      <Provider store={store}>
        <CardDetailsModal
          card={{ ...card, ...overrides }}
          onTaskUpdate={onTaskUpdate}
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

  test('saves a due date change', () => {
    renderModal();
    fireEvent.click(screen.getByText('05/01/2025'));
    const input = screen.getByPlaceholderText('YYYY-MM-DD');
    fireEvent.change(input, { target: { value: '2025-01-10' } });

    expect(onTaskUpdate).toHaveBeenCalledWith('dueDate', '2025-01-10');
  });

  test('saves a priority change', () => {
    renderModal();
    fireEvent.click(screen.getByText('Low'));
    fireEvent.change(screen.getByLabelText('Task priority'), { target: { value: 'high' } });

    expect(onTaskUpdate).toHaveBeenCalledWith('priority', 'high');
  });

  test('assigns a user', () => {
    renderModal({ assignee: null, assigneeDisplay: '' });
    fireEvent.click(screen.getByText('Unassigned'));
    fireEvent.change(screen.getByLabelText('Task assignee'), { target: { value: 'user-1' } });

    expect(onTaskUpdate).toHaveBeenCalledWith('assignee', 'user-1');
  });

  test('unassigns a user', () => {
    renderModal();
    fireEvent.click(screen.getByText('Alex Member'));
    fireEvent.change(screen.getByLabelText('Task assignee'), { target: { value: '' } });

    expect(onTaskUpdate).toHaveBeenCalledWith('assignee', null);
  });
});
