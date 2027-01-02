import React from "react";
import { motion } from "framer-motion";
import { BsPersonCircle } from "react-icons/bs";
import { formatCalendarDate } from "./calendarDate";
import consts from "../../../consts/consts";
import usePBMUpdate from "../hooks/usePBMUpdate";
import useFetchUsers from "../../members/hooks/useFetchUsers";
import DropIndicator from "./DropIndicator";
import CardDetailsModal from "./CardDetailsModal";

const formatCardDate = (value) => formatCalendarDate(value, "dd/MM/yyyy");

const getCardDateLabel = (card) => {
  const start = formatCardDate(card.startDate);
  const due = formatCardDate(card.dueDate);
  if (start && due) return `${start} - ${due}`;
  if (start) return `Start: ${start}`;
  if (due) return `Due: ${due}`;
  return "";
};

const Card = ({ handleDragStart, card, projectId, projectMembers = [], membershipStatus, refreshMembers }) => {
  const priorityConsts = consts.priorityConsts;
  const users = useFetchUsers();
  const taskUpdate = usePBMUpdate({ projectId });
  const assigneeDisplay = !card.assignee || card.assignee === "no_assignee"
    ? "Unassigned"
    : users.data?.find((user) => user._id === card.assignee)?.name ||
      card.assigneeDisplay ||
      card.assignee;

  const updateTaskField = (field, value) => {
    const task = { task_id: card.task_id, [field]: value };
    if (field === "startDate" || field === "dueDate" || field === "assignee") {
      return taskUpdate.mutateAsync(task);
    }
    taskUpdate.mutate(task);
  };

  return (
    <>
      <DropIndicator beforeId={card._id} column={card.column} />
      <motion.div
        layout
        layoutId={card._id}
        draggable="true"
        onDragStart={(event) => handleDragStart(event, card)}
        onClick={() => document.getElementById(`card-modal-${card._id}`).showModal()}
        className="cursor-grab rounded border border-neutral-700 bg-neutral-800 p-3 active:cursor-grabbing flex flex-col gap-1"
      >
        <p className="text-sm text-neutral-100">{card.title}</p>
        <div className="flex flex-row flex-wrap gap-1">
          {getCardDateLabel(card) && (
            <p className="text-xs w-fit whitespace-nowrap text-neutral-100 rounded-lg p-1 bg-neutral-900 text-neutral-400">
              {getCardDateLabel(card)}
            </p>
          )}
          <p className={`text-xs w-min text-neutral-100 rounded-lg p-1 ${priorityConsts[card.priority]?.bgColor}`}>
            {priorityConsts[card.priority]?.text}
          </p>
        </div>
        <p className="text-xs text-neutral-400 flex flex-row gap-1 items-center">
          <BsPersonCircle />
          {assigneeDisplay}
        </p>
      </motion.div>
      <CardDetailsModal card={card} onTaskUpdate={updateTaskField} projectMembers={projectMembers} membershipStatus={membershipStatus} refreshMembers={refreshMembers} />
    </>
  );
};

export default Card;
