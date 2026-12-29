import { useQuery } from '@tanstack/react-query';
import { fetchUsers } from '../api/memberApi';

const useFetchUsers = (params) => {
  const query = useQuery({
    queryKey: params !== undefined ? ['users', params] : ['users'],
    queryFn: ({ signal }) => fetchUsers(params, { signal }),
  });

  return {
    ...query,
    data: query.data?.data,
    meta: query.data?.meta,
  };
};

export default useFetchUsers;
