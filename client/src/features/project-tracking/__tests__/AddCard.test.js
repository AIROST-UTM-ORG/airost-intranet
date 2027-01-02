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
