import { useMutation, useQueryClient } from '@tanstack/react-query';
import apiClient from '../../../shared/api/client';

const usePBMUpdate = ({ projectId }) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (task) => {
      const response = await apiClient.put('/projects/update', {
        projectId,
        tasks: task,
      });
      return response;
    },
    onSettled: (_data, _error, task) => Promise.all([
      queryClient.invalidateQueries({ queryKey: ['projectBoard', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['taskHistory', task.task_id] }),
    ]),
    onError: (error) => {
      console.error('Failed to update project task:', error.response?.data || error.message);
    },
  });
};

export default usePBMUpdate;
