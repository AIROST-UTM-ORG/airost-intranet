import React from "react";
import { motion } from "framer-motion";
import { BsPersonCircle } from "react-icons/bs";
import CardDateBadge from "./CardDateBadge";
import consts from "../../../consts/consts";
import usePBMUpdate from "../hooks/usePBMUpdate";
import useFetchUsers from "../../members/hooks/useFetchUsers";
import DropIndicator from "./DropIndicator";
import CardDetailsModal from "./CardDetailsModal";

const Card = ({ handleDragStart, card, projectId, today }) => {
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
    if (field === "startDate" || field === "dueDate") {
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
        <div className="flex min-w-0 flex-row flex-wrap gap-3">
          <CardDateBadge startDate={card.startDate} dueDate={card.dueDate} today={today} completed={card.column === "done"} />
          <p className={`text-xs w-min text-neutral-100 rounded-lg p-1 ${priorityConsts[card.priority]?.bgColor}`}>
            {priorityConsts[card.priority]?.text}
          </p>
        </div>
        <p className="text-xs text-neutral-400 flex flex-row gap-1 items-center">
          <BsPersonCircle />
          {assigneeDisplay}
        </p>
      </motion.div>
      <CardDetailsModal card={card} onTaskUpdate={updateTaskField} />
    </>
  );
};

export default Card;
