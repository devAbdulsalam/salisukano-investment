import { useContext, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, Search } from 'lucide-react';
import Loader from '../components/Loader';
import getError from '../hooks/getError';
import AuthContext from '../context/authContext';
import {
	fetchCustomers,
	fetchCompanyWaybillSummary,
} from '../hooks/axiosApis';
import { formatDateWat } from '../utils/watDate';

/** Register → list of companies with their waybill/invoice totals. */
const RegisterCompanies = () => {
	const navigate = useNavigate();
	const { user } = useContext(AuthContext);
	const [search, setSearch] = useState('');
	const [hideEmpty, setHideEmpty] = useState(false);

	const companiesQuery = useQuery({
		queryKey: ['customers'],
		queryFn: async () => fetchCustomers(user),
	});
	const summaryQuery = useQuery({
		queryKey: ['waybill-registers', 'companies-summary'],
		queryFn: async () => fetchCompanyWaybillSummary(user),
	});

	const rows = useMemo(() => {
		const companies = Array.isArray(companiesQuery.data)
			? companiesQuery.data
			: [];
		const summary = summaryQuery.data || {};
		const term = search.trim().toLowerCase();
		return companies
			.map((c) => ({
				...c,
				waybills: 0,
				net: 0,
				invoices: 0,
				amount: 0,
				...(summary[c._id] || {}),
			}))
			.filter((c) => !term || c.name?.toLowerCase().includes(term))
			.filter((c) => !hideEmpty || c.waybills > 0 || c.invoices > 0)
			.sort(
				(a, b) =>
					b.waybills + b.invoices - (a.waybills + a.invoices) ||
					(a.name || '').localeCompare(b.name || ''),
			);
	}, [companiesQuery.data, summaryQuery.data, search, hideEmpty]);

	const totals = useMemo(
		() =>
			rows.reduce(
				(acc, r) => ({
					waybills: acc.waybills + r.waybills,
					net: acc.net + r.net,
					invoices: acc.invoices + r.invoices,
				}),
				{ waybills: 0, net: 0, invoices: 0 },
			),
		[rows],
	);

	if (companiesQuery.isLoading || summaryQuery.isLoading) return <Loader />;
	const error = companiesQuery.error || summaryQuery.error;
	if (error)
		return (
			<div className="text-center text-red-500 p-6">
				Error loading companies: {getError(error)}
			</div>
		);

	return (
		<div className="p-6 bg-gray-50 min-h-screen">
			<div className="flex justify-between items-center mb-6 gap-2">
				<div className="flex items-center gap-2">
					<button
						onClick={() => navigate('/monthly-waybills')}
						className="text-gray-600 hover:text-gray-900"
						title="Back to Register"
					>
						<ArrowLeft size={22} />
					</button>
					<h1 className="text-xl md:text-3xl font-bold text-gray-800">
						Register by Company
					</h1>
				</div>
				<button
					onClick={() => navigate('/waybill')}
					className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
				>
					Register
				</button>
			</div>

			<div className="w-full grid sm:grid-cols-3 gap-4 mb-4">
				{[
					{ label: 'Companies', value: rows.length },
					{ label: 'Register Waybills', value: totals.waybills },
					{ label: 'Net (KG)', value: totals.net },
				].map(({ label, value }) => (
					<div
						key={label}
						className="p-5 bg-white flex flex-col rounded-xl gap-2 border border-gray-200 hover:shadow-md"
					>
						<span className="text-gray-500 text-sm font-medium">{label}</span>
						<span className="text-xl font-bold">
							{(value || 0).toLocaleString()}
						</span>
					</div>
				))}
			</div>

			<div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
				<div className="flex items-center bg-white rounded-md shadow-sm border border-gray-200 p-0.5 sm:w-96">
					<Search className="text-gray-400 ml-2" size={20} />
					<input
						type="text"
						placeholder="Search company..."
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						className="w-full p-2 outline-none"
					/>
				</div>
				<label className="flex items-center gap-2 text-sm text-gray-700">
					<input
						type="checkbox"
						checked={hideEmpty}
						onChange={(e) => setHideEmpty(e.target.checked)}
					/>
					Only companies with waybills
				</label>
			</div>

			<div className="bg-white rounded-md shadow overflow-x-auto">
				<table className="min-w-full divide-y divide-gray-200">
					<thead className="bg-gray-50">
						<tr>
							{[
								'S/N',
								'Company',
								'Waybills',
								'Net (KG)',
								'Invoices',
								'Invoice Amount (₦)',
								'Last Activity',
							].map((h) => (
								<th
									key={h}
									className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap"
								>
									{h}
								</th>
							))}
						</tr>
					</thead>
					<tbody className="bg-white divide-y divide-gray-200">
						{rows.length === 0 ? (
							<tr>
								<td colSpan="7" className="px-6 py-4 text-center text-gray-500">
									No company found.
								</td>
							</tr>
						) : (
							rows.map((c, index) => (
								<tr
									key={c._id}
									onClick={() => navigate(`/register/companies/${c._id}`)}
									className="hover:bg-gray-50 cursor-pointer"
								>
									<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
										{index + 1}
									</td>
									<td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
										<div className="flex items-center gap-2">
											<Building2 size={16} className="text-gray-400" />
											{c.name}
										</div>
									</td>
									<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
										{c.waybills.toLocaleString()}
									</td>
									<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
										{c.net.toLocaleString()}
									</td>
									<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
										{c.invoices.toLocaleString()}
									</td>
									<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
										{c.amount.toLocaleString()}
									</td>
									<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
										{c.lastDate ? formatDateWat(c.lastDate, 'dd/MM/yyyy') : '-'}
									</td>
								</tr>
							))
						)}
					</tbody>
				</table>
			</div>
		</div>
	);
};

export default RegisterCompanies;
