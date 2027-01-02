import React, { useEffect, useMemo, useRef, useState } from "react";
import Column from "./Column";
import BurnBarrel from "./BurnBarrel";
import { useQuery } from '@tanstack/react-query';
import useFetchUsers from "../../members/hooks/useFetchUsers";
import { useParams } from "react-router-dom";
import useAuth from "../../../hooks/useAuth";
import useGetProjects from "../../projects/hooks/useGetProjects";
import apiClient from "../../../shared/api/client";

const Board = () => {
    const [cards, setCards] = useState([]);
    const {projectId} = useParams();
    const { user } = useAuth();

    const projectsQuery = useGetProjects();
    const [membershipRequest, setMembershipRequest] = useState({ status: "idle" });
    const requestId = useRef(0);
    const currentProject = projectsQuery.data
        ?.find(project => String(project.projectId) === String(projectId));
    const projectTitle = currentProject?.title;

    useEffect(() => {
        requestId.current += 1;
        setMembershipRequest({ status: "idle" });
        return () => { requestId.current += 1; };
    }, [projectId]);

    const refreshMembers = async () => {
        const id = ++requestId.current;
        setMembershipRequest({ status: "loading" });
        try {
            const result = await projectsQuery.refetch({ cancelRefetch: false });
            const project = result.data?.find(item => String(item.projectId) === String(projectId));
            if (result.isError || !Array.isArray(project?.members)) throw new Error("Membership unavailable");
            if (id === requestId.current) setMembershipRequest({ status: "ready", project });
        } catch {
            if (id === requestId.current) setMembershipRequest({ status: "error" });
        }
    };

    const membersProject = membershipRequest.status === "ready" ? membershipRequest.project : currentProject;
    const projectMembers = useMemo(() => {
        if (!Array.isArray(membersProject?.members)) return [];
        const seen = new Set();
        return membersProject.members.reduce((list, member) => {
            const id = member?.user?._id ?? member?.userId;
            const name = member?.user?.name;
            if (!id || !name || seen.has(String(id))) return list;
            seen.add(String(id));
            list.push({ _id: String(id), name });
            return list;
        }, []);
    }, [membersProject]);

    const getProjectBoard = async () => {
        const response = await apiClient.get(`/projects/tracking/${projectId}`);
        return response.data.data ?? response.data;
    };

    const { data: projectBoard } = useQuery({
        queryKey:["projectBoard", projectId],
        queryFn: getProjectBoard,
        enabled: !Number.isNaN(Number(projectId))
    });

    useEffect(() => {
        setCards(projectBoard?.tasks ?? []);
    }, [projectId, projectBoard]);

    useFetchUsers();

    return (
        <div className="h-screen w-full flex flex-col items-center justify-center">
            <div className="w-11/12 mb-3">
                <h1 className="text-4xl font-extrabold">{!!projectTitle ? projectTitle : ""}</h1>
            </div>
            <div className="h-5/6 w-11/12 rounded-lg bg-neutral-900 text-neutral-50">
                <div className="flex h-full w-full gap-3 p-12 overflow-scroll">
                <Column
                    title="Backlog"
                    column="backlog"
                    headingColor="text-neutral-500"
                    cards={cards}
                    setCards={setCards}
                    projectId={projectId}
                    projectMembers={projectMembers}
                    membershipStatus={membershipRequest.status}
                    refreshMembers={refreshMembers}
                    user={user}
                />
                <Column
                    title="TODO"
                    column="todo"
                    headingColor="text-yellow-200"
                    cards={cards}
                    setCards={setCards}
                    projectId={projectId}
                    projectMembers={projectMembers}
                    membershipStatus={membershipRequest.status}
                    refreshMembers={refreshMembers}
                    user={user}
                />
                <Column
                    title="In progress"
                    column="doing"
                    headingColor="text-blue-200"
                    cards={cards}
                    setCards={setCards}
                    projectId={projectId}
                    projectMembers={projectMembers}
                    membershipStatus={membershipRequest.status}
                    refreshMembers={refreshMembers}
                    user={user}
                />
                <Column
                    title="Done"
                    column="done"
                    headingColor="text-emerald-200"
                    cards={cards}
                    setCards={setCards}
                    projectId={projectId}
                    projectMembers={projectMembers}
                    membershipStatus={membershipRequest.status}
                    refreshMembers={refreshMembers}
                    user={user}
                />
                <BurnBarrel 
                    setCards={setCards} 
                    cards={cards} 
                    projectId={projectId}
                    user={user}
                />
                </div>
            </div>
    </div>
    );
};

export default Board;
