import { useQueryClient, useMutation } from '@tanstack/react-query';
import apiClient from '../../../shared/api/client';

//update tasks in the project board in MongoDB
const usePBMCreate = ({projectId}) => {
    const queryClient = useQueryClient();
    
    const updateProjectBoard = async (cards) => {
        try {
          const tasks = cards.map(({ assigneeDisplay, createdByDisplay, ...task }) => task);
          console.log("Sending project board data:", { tasks });
          const response = await apiClient.post('/projects/tracking', {
            projectId:projectId,
            tasks,
          });
      
          console.log("Response from server:", response.data);
          return response;
        } catch (error) {
          console.error("Error while creating project board:", error.response?.data || error.message);
          throw error; // re-throw so that react-query's onError still works
        }
      };
    return useMutation({
        mutationFn: updateProjectBoard,
        onSuccess: (data) => {
            console.log("Project board create successfully from usePBMCreate.js",data);
            queryClient.invalidateQueries({ queryKey: ["projectBoard", projectId] });
           
          },
        onError: (error) => {
        console.error("Failed to create project board:", error.response?.data || error.message);
        },
          
    });
};
 
export default usePBMCreate;
