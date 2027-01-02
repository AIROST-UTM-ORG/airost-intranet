import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CardDateField from "../components/cardDetails/CardDateField";

const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

test("keeps the editor open until the date update succeeds", async () => {
  const request = deferred();
  const onTaskUpdate = jest.fn(() => request.promise);
  render(<CardDateField field="startDate" value="2099-01-01"
    placeholder="Start date" onTaskUpdate={onTaskUpdate} />);

  fireEvent.click(screen.getByText("1 Jan 2099"));
  fireEvent.change(screen.getByPlaceholderText("Start date"), { target: { value: "2099-01-03" } });
  expect(onTaskUpdate).toHaveBeenCalledWith("startDate", "2099-01-03");
  expect(screen.getByRole("status")).toHaveTextContent("Saving date");
  expect(screen.getByPlaceholderText("Start date")).toBeInTheDocument();

  await act(async () => request.resolve());
  await waitFor(() => expect(screen.queryByPlaceholderText("Start date")).not.toBeInTheDocument());
  expect(screen.getByText("3 Jan 2099")).toBeInTheDocument();
});

test("shows a failed update inline and allows retrying the selected date", async () => {
  const request = deferred();
  const retry = deferred();
  const onTaskUpdate = jest.fn()
    .mockReturnValueOnce(request.promise)
    .mockReturnValueOnce(retry.promise);
  render(<CardDateField field="dueDate" value="2099-01-10"
    placeholder="Due date" onTaskUpdate={onTaskUpdate} />);

  fireEvent.click(screen.getByText("10 Jan 2099"));
  fireEvent.change(screen.getByPlaceholderText("Due date"), { target: { value: "2099-01-12" } });
  await act(async () => request.reject({ response: { data: { error: { message: "Update denied." } } } }));
  expect(screen.getByRole("alert")).toHaveTextContent("Update denied.");
  expect(screen.getByPlaceholderText("Due date")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Retry save" }));
  expect(onTaskUpdate).toHaveBeenLastCalledWith("dueDate", "2099-01-12");
  await act(async () => retry.resolve());
  await waitFor(() => expect(screen.getByText("12 Jan 2099")).toBeInTheDocument());
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("cancelling after a failure restores the saved date", async () => {
  const request = deferred();
  render(<CardDateField field="dueDate" value="2099-01-10" placeholder="Due date"
    onTaskUpdate={() => request.promise} />);
  fireEvent.click(screen.getByText("10 Jan 2099"));
  fireEvent.change(screen.getByPlaceholderText("Due date"), { target: { value: "2099-01-12" } });
  await act(async () => request.reject(new Error("Network error")));
  expect(screen.getByRole("alert")).toHaveTextContent("Could not save the date");
  fireEvent.click(screen.getByRole("button", { name: "Cancel date edit" }));
  expect(screen.getByText("10 Jan 2099")).toBeInTheDocument();
});
