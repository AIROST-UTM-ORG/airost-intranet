import React, { useEffect, useState } from "react";
import { FiPlus} from "react-icons/fi";
import { motion } from "framer-motion";
import Datepicker from "react-tailwindcss-datepicker"; 
import { useForm } from "react-hook-form";
import { calendarDate, pickerDate, todayInKualaLumpur } from "./calendarDate";
import {v4 as uuidv4} from 'uuid'
import { message } from "antd";

const AddCard = ({ column, cards, setCards, addNewCard, projectMembers = [], membershipStatus = "ready", refreshMembers }) => {
    const [adding, setAdding] = useState(false);
    const [messageApi, contextHolder] = message.useMessage();
    const[task_id,setTaskId]=useState(uuidv4())
    const [startDate, setStartDate] = useState({
        startDate: null,
        endDate: null,
    });
    const [dueDate, setDueDate] = useState({
        startDate: null,
        endDate: null,
    });
    const [dateError, setDateError] = useState("");
    const {
        register,
        handleSubmit,
        reset,
        getValues,
        setValue,
        formState: { errors },
      } = useForm({
        defaultValues:{
            title: '',
            description: "",
            assignee: null,
            priority: "low",
        }
      })

    useEffect(() => {
        const assignee = getValues("assignee");
        if (membershipStatus === "ready" && assignee && !projectMembers.some(member => member._id === assignee)) {
            setValue("assignee", "");
        }
    }, [membershipStatus, projectMembers, getValues, setValue]);
      
    const onSubmit = async (data) => {
        try{
            if (!data.title.trim().length) return;
            if (data.assignee && (membershipStatus !== "ready" || !projectMembers.some(member => member._id === data.assignee))) {
                messageApi.error("Please select a valid project member or No assignee.");
                return;
            }
            if (
                startDate?.startDate &&
                calendarDate(startDate.startDate) < todayInKualaLumpur()
            ) {
                setDateError("Start date cannot be in the past.");
                return;
            }
            if (
                startDate?.startDate &&
                dueDate?.startDate &&
                calendarDate(startDate.startDate) > calendarDate(dueDate.startDate)
            ) {
                setDateError("Start date cannot be after due date.");
                return;
            }
            setDateError("");

            const newCard = {
                column,
                title: data.title.trim(),
                assignee: data.assignee || null,
                description: data.description,
                priority: data.priority,
                startDate: calendarDate(startDate?.startDate),
                dueDate: calendarDate(dueDate?.startDate),
                task_id: task_id,
            };
            
            const nextCards = [...cards, newCard];
            setCards(nextCards);
            await addNewCard(nextCards);
            setStartDate({ startDate: null, endDate: null });
            setDueDate({ startDate: null, endDate: null });
            console.log("New card added from AddCard.js: ", newCard.title);
            setAdding(false);
            reset();
        }
        catch(err){
            console.error("Error adding card: ", err);
            setCards((currentCards) => currentCards.filter((card) => card.task_id !== task_id));
            messageApi.error(
                err.response?.data?.error?.message ||
                    err.response?.data?.message ||
                    "Error occur, please try again."
            );
        }
      }
    
    return (
        <>
        {contextHolder}
        {adding ? (
            <motion.form layout onSubmit={handleSubmit(onSubmit)}>
            <div className="w-full rounded border border-violet-400 bg-violet-400/20 p-3 
                    text-sm text-neutral-50 placeholder-violet-300 focus:outline-0
                    grid grid-cols-3 gap-3">
                <input type="text"
                    {...register("title",{required: true})}
                    autoFocus
                    placeholder="Add new task..."
                    className="input input-bordered w-full max-w-xs input-xs bg-neutral-800 col-span-3"
                />
                <textarea 
                    {...register("description")}
                    className="textarea textarea-bordered textarea-xs col-span-3 bg-neutral-800" 
                    placeholder="Description">
                </textarea>
                <div className="h-min col-span-3 flex flex-col gap-2">    
                        <Datepicker 
                            asSingle={true} 
                            useRange={false}
                            placeholder="Start date"
                            value={startDate} 
                            minDate={pickerDate(todayInKualaLumpur())}
                            maxDate={pickerDate(dueDate?.startDate)}
                            onChange={(newValue) => {
                                setDateError("");
                                setStartDate(newValue || { startDate: null, endDate: null }); 
                            }} 
                            inputClassName="text-xs w-full bg-neutral-800 text-white focus:outline-none pl-2.5 pr-8 py-1 rounded"
                            containerClassName="relative task-datepicker"
                            popoverDirection="down"
                        /> 
                        <Datepicker 
                            asSingle={true} 
                            useRange={false}
                            placeholder="Due date"
                            value={dueDate} 
                            minDate={pickerDate(startDate?.startDate)}
                            onChange={(newValue) => {
                                setDateError("");
                                setDueDate(newValue || { startDate: null, endDate: null }); 
                            }} 
                            inputClassName="text-xs w-full bg-neutral-800 text-white focus:outline-none pl-2.5 pr-8 py-1 rounded"
                            containerClassName="relative task-datepicker"
                            popoverDirection="down"
                        /> 
                        {dateError && <p className="text-xs text-red-400">{dateError}</p>}
                    </div>
                    <select
                        {...register("priority")}
                        className="select select-bordered select-xs w-full max-w-xs bg-neutral-800 col-span-3"
                        placeholder="Priority">
                        <option value="low" disabled selected hidden>Task Priority</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                    </select>
                    <select
                        {...register("assignee")}
                        aria-label="Task assignee"
                        className="select select-bordered select-xs w-full max-w-xs bg-neutral-800 col-span-3">
                            <option value="">No assignee</option>
                            {projectMembers.map(member => {
                                return (<option key={member._id} value={member._id} disabled={membershipStatus !== "ready"}>{member.name}</option>)
                            })}
                    </select>
                    {membershipStatus === "loading" && <p role="status" className="col-span-3">Loading project members…</p>}
                    {membershipStatus === "error" && (
                        <div role="alert" className="col-span-3">
                            Could not load project members.{" "}
                            <button type="button" onClick={refreshMembers}>Retry</button>
                        </div>
                    )}
                <div className="mt-1.5 flex items-center justify-end gap-1.5 col-span-3">
                    <button
                    type="button"
                    onClick={() => setAdding(false)}
                    className="px-3 py-1.5 text-xs text-neutral-400 transition-colors hover:text-neutral-50"
                    >
                    Close
                    </button>
                    <button
                    type="submit"
                    className="btn btn-xs"
                    >
                    <span>Add</span>
                    <FiPlus />
                    </button>
                </div>
            </div>
            </motion.form>
        ) : (
            <motion.button
            layout
            onClick={() => {
                setTaskId(uuidv4())
                setAdding(true)
                refreshMembers?.()
            }}
            className="flex w-full items-center gap-1.5 px-3 py-1.5 text-xs text-neutral-400 transition-colors hover:text-neutral-50"
            >
            <span>Add card</span>
            <FiPlus />
            </motion.button>
        )}
        </>
    );
    };

export default AddCard;
