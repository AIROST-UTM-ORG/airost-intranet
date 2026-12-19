import { useQuery } from '@tanstack/react-query';
import { fetchUsers } from '../services/memberApi';

const useFetchUsers = () => {
    return useQuery({
        queryKey: ['users'],
        queryFn: fetchUsers,
    });
};

export default useFetchUsers;
