import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import Column from '../components/Column';
import usePBMCreate from '../hooks/usePBMCreate';
import usePBMRefresh from '../hooks/usePBMRefresh';

jest.mock('../hooks/usePBMCreate', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('../hooks/usePBMRefresh', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('../components/AddCard', () => () => null);
jest.mock('../components/Card', () => ({ card, handleDragStart }) => (
  <button
    data-testid={`card-${card._id}`}
    draggable
    onDragStart={(event) => handleDragStart(event, card)}
  >
    {card.title}
  </button>
));

describe('Column task movement', () => {
  const mutate = jest.fn();
  const cards = [{
    _id: 'card-1',
    task_id: 'task-1',
    title: 'Move me',
    column: 'backlog',
  }];
  const setCards = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    usePBMCreate.mockReturnValue({ mutate: jest.fn() });
    usePBMRefresh.mockReturnValue({ mutate });
  });

  test('persists a column move with the updated board task order', () => {
    const { container } = render(
      <>
        <Column title="Backlog" headingColor="" cards={cards} setCards={setCards} projectId="42" column="backlog" />
        <Column title="Todo" headingColor="" cards={cards} setCards={setCards} projectId="42" column="todo" />
      </>
    );
    const draggedCard = screen.getByTestId('card-card-1');
    const dragStart = new Event('dragstart', { bubbles: true });
    Object.defineProperty(dragStart, 'dataTransfer', {
      value: { setData: jest.fn() },
    });
    fireEvent(draggedCard, dragStart);
    const todoDropZone = container.querySelector('[data-column="todo"]').parentElement;
    fireEvent.dragOver(todoDropZone, { clientY: 0 });
    const drop = new Event('drop', { bubbles: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: { getData: () => 'card-1' },
    });
    fireEvent(todoDropZone, drop);

    expect(setCards).toHaveBeenCalledWith([
      { ...cards[0], column: 'todo' },
    ]);
    expect(mutate).toHaveBeenCalledWith([
      { ...cards[0], column: 'todo' },
    ]);
  });
});
