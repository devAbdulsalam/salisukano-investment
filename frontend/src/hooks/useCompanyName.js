import { useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import AuthContext from '../context/authContext';
import { fetchCustomers } from './axiosApis';

/**
 * Resolve a company (Customer) id to its name, using the shared
 * ['customers'] query cache. Also accepts a populated { _id, name } object.
 */
const useCompanyName = (company) => {
	const { user } = useContext(AuthContext);
	const { data } = useQuery({
		queryKey: ['customers'],
		queryFn: async () => fetchCustomers(user),
	});
	if (!company) return '';
	if (typeof company === 'object') return company.name || '';
	const found = Array.isArray(data) ? data.find((c) => c._id === company) : null;
	return found?.name || '';
};

export default useCompanyName;
