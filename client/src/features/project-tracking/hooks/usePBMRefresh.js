import { useQueryClient, useMutation } from '@tanstack/react-query';
import apiClient from '../../../shared/api/client';

const usePBMRefresh = ({projectId, cards}) => {
    const queryClient = useQueryClient();
    const updateProjectBoard = async (updatedCards) => {
    try{
        const tasks = (updatedCards ?? cards).map(
            ({ assigneeDisplay, createdByDisplay, ...task }) => task,
        );
        const response=await apiClient.put('/projects/tracking',{
            projectId:projectId,
            tasks,
        });
        return response;
    }catch(err){
        console.error("Error while updating project board:", err.response?.data || err.message);
        throw err; // re-throw so that react-query's onError still works
    }
};
    return useMutation({
        mutationFn: updateProjectBoard,
        onSuccess: (data) => {
            queryClient.invalidateQueries({ queryKey: ["projectBoard", projectId] });
            console.log("Project board updated successfully", data);
          },
          onError:(err)=>{
            console.error("Failed to update project board:", err.response?.data || err.message);
          }
    });
};
 
export default usePBMRefresh;
