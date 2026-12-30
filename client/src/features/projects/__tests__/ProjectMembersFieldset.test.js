import { fireEvent, render, screen } from "@testing-library/react";
import ProjectMembersFieldset from "../components/ProjectMembersFieldset";

test("clears a pending member selection when that user becomes the project lead", () => {
  const setSelectedMembers = jest.fn();
  const props = {
    users: {},
    availableUsers: [{ _id: "user-1", name: "Alex" }],
    selectedMembers: [],
    setSelectedMembers,
    projectLeadId: "",
    taskCountByMember: new Map(),
    memberSectionLabel: "Select project members",
  };
  const { rerender } = render(<ProjectMembersFieldset {...props} />);

  fireEvent.change(screen.getByLabelText("Choose a project member"), { target: { value: "user-1" } });
  expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();

  rerender(<ProjectMembersFieldset {...props} projectLeadId="user-1" />);
  expect(screen.getByLabelText("Choose a project member")).toHaveValue("");
  expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
  expect(setSelectedMembers).not.toHaveBeenCalled();
});
