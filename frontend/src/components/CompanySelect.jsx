import { useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import AuthContext from '../context/authContext';
import { fetchCustomers } from '../hooks/axiosApis';

/**
 * Dropdown of companies (Customer records). Value is the company _id,
 * or '' when no company is selected.
 */
const CompanySelect = ({ value, onChange, className = '', placeholder }) => {
	const { user } = useContext(AuthContext);
	const { data, isLoading } = useQuery({
		queryKey: ['customers'],
		queryFn: async () => fetchCustomers(user),
	});
	const companies = Array.isArray(data)
		? [...data].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
		: [];

	return (
		<select
			value={value || ''}
			onChange={(e) => onChange(e.target.value)}
			disabled={isLoading}
			className={
				className ||
				'input w-full h-[44px] rounded-md border border-gray6 px-2 text-base bg-white'
			}
		>
			<option value="">
				{isLoading ? 'Loading companies...' : placeholder || '-- No company --'}
			</option>
			{companies.map((c) => (
				<option key={c._id} value={c._id}>
					{c.name}
				</option>
			))}
		</select>
	);
};

export default CompanySelect;
