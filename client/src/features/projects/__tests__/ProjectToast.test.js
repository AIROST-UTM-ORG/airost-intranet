import { act, fireEvent, render, screen } from "@testing-library/react";
import ProjectToast from "../components/ProjectToast";

describe("ProjectToast", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("dismisses automatically after five seconds", () => {
    const onDismiss = jest.fn();
    render(<ProjectToast message="Project saved." onDismiss={onDismiss} />);

    act(() => jest.advanceTimersByTime(4999));
    expect(onDismiss).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(1));
    expect(onDismiss).toHaveBeenCalledWith("");
  });

  test("dismisses when the close button is pressed", () => {
    const onDismiss = jest.fn();
    render(<ProjectToast message="Project saved." onDismiss={onDismiss} />);

    fireEvent.click(screen.getByRole("button", { name: "Dismiss notification" }));

    expect(onDismiss).toHaveBeenCalledWith("");
  });
});
