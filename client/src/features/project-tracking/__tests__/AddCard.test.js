import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddCard from '../components/AddCard';

jest.mock('../../members/hooks/useFetchUsers', () => () => ({
  data: [
    { _id: 'user-1', name: 'Project Member' },
    { _id: 'user-2', name: 'Outside Member' },
  ],
}));

jest.mock('react-tailwindcss-datepicker', () => () => <div data-testid="datepicker" />);

describe('AddCard assignee selection', () => {
  const projectMembers = [{ _id: 'user-1', name: 'Project Member' }];

  test('shows only project members and No assignee in the dropdown', () => {
    render(
      <AddCard
        column="todo"
        cards={[]}
        setCards={jest.fn()}
        addNewCard={jest.fn()}
        projectMembers={projectMembers}
      />
    );

    fireEvent.click(screen.getByText('Add card'));

    const assigneeSelect = screen.getByDisplayValue('No assignee');
    const options = Array.from(assigneeSelect.options).map((option) => ({
      value: option.value,
      label: option.textContent,
    }));

    expect(options).toEqual([
      { value: '', label: 'No assignee' },
      { value: 'user-1', label: 'Project Member' },
    ]);
  });

  test('creates a task without an assignee', async () => {
    const addNewCard = jest.fn().mockResolvedValue(undefined);
    const setCards = jest.fn();

    render(
      <AddCard
        column="todo"
        cards={[]}
        setCards={setCards}
        addNewCard={addNewCard}
        projectMembers={projectMembers}
      />
    );

    fireEvent.click(screen.getByText('Add card'));
    fireEvent.change(screen.getByPlaceholderText('Add new task...'), {
      target: { value: 'Unassigned task' },
    });
    fireEvent.click(screen.getByText('Add'));

    await waitFor(() => {
      expect(addNewCard).toHaveBeenCalledTimes(1);
    });

    expect(addNewCard.mock.calls[0][0][0]).toMatchObject({
      title: 'Unassigned task',
      column: 'todo',
      assignee: null,
    });
  });

  test.each(['loading', 'error'])('creates an unassigned task while membership is %s', async (status) => {
    const addNewCard = jest.fn().mockResolvedValue(undefined);
    render(
      <AddCard column="todo" cards={[]} setCards={jest.fn()} addNewCard={addNewCard}
        projectMembers={projectMembers} membershipStatus={status} />
    );
    fireEvent.click(screen.getByText('Add card'));
    const select = screen.getByLabelText('Task assignee');
    expect(Array.from(select.options).find(option => option.value === 'user-1')).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('Add new task...'), { target: { value: 'Unassigned task' } });
    fireEvent.click(screen.getByText('Add'));
    await waitFor(() => expect(addNewCard).toHaveBeenCalledTimes(1));
    expect(addNewCard.mock.calls[0][0][0].assignee).toBeNull();
  });

  test('clears a removed member after membership refresh', async () => {
    const addNewCard = jest.fn().mockResolvedValue(undefined);
    const props = { column: 'todo', cards: [], setCards: jest.fn(), addNewCard };
    const view = render(<AddCard {...props} projectMembers={projectMembers} />);
    fireEvent.click(screen.getByText('Add card'));
    fireEvent.change(screen.getByLabelText('Task assignee'), { target: { value: 'user-1' } });

    view.rerender(<AddCard {...props} projectMembers={[]} membershipStatus="loading" />);
    view.rerender(<AddCard {...props} projectMembers={[]} membershipStatus="ready" />);
    expect(screen.getByLabelText('Task assignee')).toHaveValue('');

    fireEvent.change(screen.getByPlaceholderText('Add new task...'), { target: { value: 'Task' } });
    fireEvent.click(screen.getByText('Add'));
    await waitFor(() => expect(addNewCard).toHaveBeenCalledTimes(1));
    expect(addNewCard.mock.calls[0][0][0].assignee).toBeNull();
  });

  test('creates a task assigned to a project member', async () => {
    const addNewCard = jest.fn().mockResolvedValue(undefined);
    const setCards = jest.fn();

    render(
      <AddCard
        column="todo"
        cards={[]}
        setCards={setCards}
        addNewCard={addNewCard}
        projectMembers={projectMembers}
      />
    );

    fireEvent.click(screen.getByText('Add card'));
    fireEvent.change(screen.getByPlaceholderText('Add new task...'), {
      target: { value: 'Assigned task' },
    });
    fireEvent.change(screen.getByDisplayValue('No assignee'), {
      target: { value: 'user-1' },
    });
    fireEvent.click(screen.getByText('Add'));

    await waitFor(() => {
      expect(addNewCard).toHaveBeenCalledTimes(1);
    });

    expect(addNewCard.mock.calls[0][0][0]).toMatchObject({
      title: 'Assigned task',
      column: 'todo',
      assignee: 'user-1',
    });
  });
});
