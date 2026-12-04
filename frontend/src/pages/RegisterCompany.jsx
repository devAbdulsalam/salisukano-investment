import { useContext, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
	ArrowLeft,
	ArrowUpDown,
	Pencil,
	Plus,
	RefreshCw,
	Search,
	Trash2,
} from 'lucide-react';
import Loader from '../components/Loader';
import getError from '../hooks/getError';
import AuthContext from '../context/authContext';
import {
	fetchCustomers,
	fetchCompanyRegisteredWaybills,
	fetchCompanyInvoices,
} from '../hooks/axiosApis';
import { formatDateWat, toInputDateWat } from '../utils/watDate';

const API_URL = import.meta.env.VITE_API_URL;

// Invoice brand stored in Waybill.company
const INVOICE_TYPES = {
	skil: { label: 'SKIL', path: '/register-invoices' },
	vtc: { label: 'VTC', path: '/vtc-invoice' },
	mikiya: { label: 'MIKIYA', path: '/mikiya-invoice' },
};
const invoiceType = (inv) => INVOICE_TYPES[inv.company] || INVOICE_TYPES.skil;

const fmtDate = (d) => (d ? formatDateWat(d, 'dd/MM/yyyy') : '');

const Th = ({ label, sortKey, onSort }) => (
	<th
		onClick={sortKey ? () => onSort(sortKey) : undefined}
		className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider whitespace-nowrap ${
			sortKey ? 'cursor-pointer' : ''
		}`}
	>
		<div className="flex items-center gap-1">
			{label}
			{sortKey && <ArrowUpDown size={14} />}
		</div>
	</th>
);

/** Register → a single company's waybills (weighbridge register + invoices). */
const RegisterCompany = () => {
	const { companyId } = useParams();
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { user } = useContext(AuthContext);

	const [tab, setTab] = useState('register'); // 'register' | 'invoices'
	const [search, setSearch] = useState('');
	const [startDate, setStartDate] = useState('');
	const [endDate, setEndDate] = useState('');
	const [type, setType] = useState('all'); // invoice type filter
	const [sortConfig, setSortConfig] = useState({
		key: 'date',
		direction: 'desc',
	});

	const authConfig = useMemo(
		() => ({ headers: { Authorization: `Bearer ${user.token}` } }),
		[user.token],
	);

	const { data: companies } = useQuery({
		queryKey: ['customers'],
		queryFn: async () => fetchCustomers(user),
	});
	const company = Array.isArray(companies)
		? companies.find((c) => c._id === companyId)
		: null;

	const registerQuery = useQuery({
		queryKey: ['waybill-registers', 'company', companyId],
		queryFn: async () => fetchCompanyRegisteredWaybills(user, companyId),
	});
	const invoicesQuery = useQuery({
		queryKey: ['waybills', 'company', companyId],
		queryFn: async () => fetchCompanyInvoices(user, companyId),
	});

	const deleteMutation = useMutation({
		mutationFn: ({ kind, id }) =>
			axios.delete(
				`${API_URL}/${kind === 'register' ? 'waybill-registers' : 'waybills'}/${id}`,
				authConfig,
			),
		onSuccess: (_, { kind }) => {
			queryClient.invalidateQueries({
				queryKey: [kind === 'register' ? 'waybill-registers' : 'waybills'],
			});
			queryClient.invalidateQueries({ queryKey: ['monthly-waybills'] });
			toast.success('Deleted successfully');
		},
		onError: (err) => toast.error(getError(err)),
	});

	const handleDelete = (kind, id) => {
		if (window.confirm('Are you sure you want to delete this record?')) {
			deleteMutation.mutate({ kind, id });
		}
	};

	const requestSort = (key) =>
		setSortConfig((prev) => ({
			key,
			direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
		}));

	const resetFilters = () => {
		setSearch('');
		setStartDate('');
		setEndDate('');
		setType('all');
	};

	// Shared search + WAT date-range + sort
	const applyFilters = (list, searchFields) => {
		let out = [...(list || [])];
		const term = search.trim().toLowerCase();
		if (term) {
			out = out.filter((row) =>
				searchFields(row).some((v) =>
					String(v ?? '')
						.toLowerCase()
						.includes(term),
				),
			);
		}
		if (startDate || endDate) {
			out = out.filter((row) => {
				const day = row.date ? toInputDateWat(row.date) : '';
				if (!day) return false;
				if (startDate && day < startDate) return false;
				if (endDate && day > endDate) return false;
				return true;
			});
		}
		const { key, direction } = sortConfig;
		const isDate = key === 'date' || key === 'createdAt';
		out.sort((a, b) => {
			const av = isDate ? new Date(a[key]).getTime() : (a[key] ?? '');
			const bv = isDate ? new Date(b[key]).getTime() : (b[key] ?? '');
			if (av < bv) return direction === 'asc' ? -1 : 1;
			if (av > bv) return direction === 'asc' ? 1 : -1;
			return 0;
		});
		return out;
	};

	const registerRows = useMemo(
		() =>
			applyFilters(registerQuery.data, (w) => [w.name, w.vehicle, w.note]),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[registerQuery.data, search, startDate, endDate, sortConfig],
	);

	const invoiceRows = useMemo(() => {
		const list = (invoicesQuery.data || []).filter(
			(inv) => type === 'all' || (inv.company || 'skil') === type,
		);
		return applyFilters(list, (inv) => [
			inv.name,
			inv.vehicle,
			inv.destination,
			inv.note,
			...(inv.items || []).map((i) => i.description),
		]);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [invoicesQuery.data, type, search, startDate, endDate, sortConfig]);

	const registerTotals = useMemo(
		() =>
			registerRows.reduce(
				(acc, w) => ({
					gross: acc.gross + (w.gross || 0),
					tare: acc.tare + (w.tare || 0),
					dust: acc.dust + (w.dust || 0),
					net: acc.net + (w.net || 0),
				}),
				{ gross: 0, tare: 0, dust: 0, net: 0 },
			),
		[registerRows],
	);
	const invoiceTotal = useMemo(
		() => invoiceRows.reduce((acc, inv) => acc + (inv.total || 0), 0),
		[invoiceRows],
	);

	if (registerQuery.isLoading || invoicesQuery.isLoading) return <Loader />;
	const error = registerQuery.error || invoicesQuery.error;
	if (error)
		return (
			<div className="text-center text-red-500 p-6">
				Error loading waybills: {getError(error)}
			</div>
		);

	const cards =
		tab === 'register'
			? [
					{ label: 'Waybills', value: registerRows.length },
					{ label: 'Gross (KG)', value: registerTotals.gross },
					{ label: 'Tare + Dust (KG)', value: registerTotals.tare + registerTotals.dust },
					{ label: 'Net (KG)', value: registerTotals.net },
				]
			: [
					{ label: 'Invoices', value: invoiceRows.length },
					{ label: 'Total Amount (₦)', value: invoiceTotal },
				];

	const newInvoicePath =
		type !== 'all' && INVOICE_TYPES[type]
			? INVOICE_TYPES[type].path
			: INVOICE_TYPES.skil.path;

	return (
		<div className="p-6 bg-gray-50 min-h-screen">
			{/* Header */}
			<div className="flex flex-wrap justify-between items-center mb-6 gap-2">
				<div className="flex items-center gap-2">
					<button
						onClick={() => navigate('/register/companies')}
						className="text-gray-600 hover:text-gray-900"
						title="Back to companies"
					>
						<ArrowLeft size={22} />
					</button>
					<div>
						<p className="text-xs text-gray-500">Register / Companies</p>
						<h1 className="text-lg md:text-2xl font-bold text-gray-800">
							{company?.name || 'Company'}
						</h1>
					</div>
				</div>
				<button
					onClick={() =>
						navigate(
							`${tab === 'register' ? '/waybill' : newInvoicePath}?companyId=${companyId}`,
						)
					}
					className="flex items-center gap-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
				>
					<Plus size={18} />
					{tab === 'register' ? 'New Waybill' : 'New Invoice'}
				</button>
			</div>

			{/* Tabs */}
			<div className="flex gap-2 mb-4 border-b border-gray-200">
				{[
					{ key: 'register', label: 'Register Waybills', count: registerQuery.data?.length || 0 },
					{ key: 'invoices', label: 'Invoices', count: invoicesQuery.data?.length || 0 },
				].map((t) => (
					<button
						key={t.key}
						onClick={() => setTab(t.key)}
						className={`px-4 py-2 -mb-px border-b-2 text-sm font-medium ${
							tab === t.key
								? 'border-blue-600 text-blue-600'
								: 'border-transparent text-gray-500 hover:text-gray-800'
						}`}
					>
						{t.label} ({t.count})
					</button>
				))}
			</div>

			{/* Summary cards */}
			<div className="w-full grid sm:grid-cols-2 md:grid-cols-4 gap-4 mb-4">
				{cards.map(({ label, value }) => (
					<div
						key={label}
						className="p-5 bg-white flex flex-col rounded-xl gap-2 border border-[#E7E7E7] hover:shadow-md"
					>
						<span className="text-[#637381] text-sm font-medium">{label}</span>
						<span className="text-xl font-bold whitespace-nowrap">
							{(value || 0).toLocaleString()}
						</span>
					</div>
				))}
			</div>

			{/* Filters */}
			<div className="w-full grid sm:grid-cols-2 md:grid-cols-4 gap-4 items-end mb-4">
				<div className="w-full">
					<p className="text-black text-sm">Search</p>
					<div className="flex items-center bg-white rounded-md shadow-sm border border-gray-200 p-0.5">
						<Search className="text-gray-400 ml-2" size={20} />
						<input
							type="text"
							placeholder={
								tab === 'register'
									? 'Customer, vehicle or note...'
									: 'Customer, vehicle, goods...'
							}
							value={search}
							onChange={(e) => setSearch(e.target.value)}
							className="w-full p-2 outline-none"
						/>
					</div>
				</div>
				<div className="w-full">
					<p className="text-black text-sm">Start date</p>
					<input
						type="date"
						value={startDate}
						onChange={(e) => setStartDate(e.target.value)}
						className="input w-full h-[46px] rounded-md border border-gray6 px-2 text-base"
					/>
				</div>
				<div className="w-full">
					<p className="text-black text-sm">End date</p>
					<input
						type="date"
						value={endDate}
						onChange={(e) => setEndDate(e.target.value)}
						className="input w-full h-[46px] rounded-md border border-gray6 px-2 text-base"
					/>
				</div>
				<div className="flex gap-2 items-end">
					{tab === 'invoices' && (
						<div className="w-full">
							<p className="text-black text-sm">Invoice type</p>
							<select
								value={type}
								onChange={(e) => setType(e.target.value)}
								className="input w-full h-[46px] rounded-md border border-gray6 px-2 text-base bg-white"
							>
								<option value="all">All</option>
								{Object.entries(INVOICE_TYPES).map(([key, t]) => (
									<option key={key} value={key}>
										{t.label}
									</option>
								))}
							</select>
						</div>
					)}
					<button
						className="h-[46px] px-3 bg-red-200 text-white rounded-md hover:bg-red-400 transition-colors"
						onClick={resetFilters}
						title="Reset filters"
					>
						<RefreshCw size={18} />
					</button>
				</div>
			</div>

			{/* Table */}
			<div className="bg-white rounded-md shadow overflow-x-auto">
				{tab === 'register' ? (
					<table className="min-w-full divide-y divide-gray-200">
						<thead className="bg-gray-50">
							<tr>
								<Th label="S/N" />
								<Th label="Customer" sortKey="name" onSort={requestSort} />
								<Th label="Date" sortKey="date" onSort={requestSort} />
								<Th label="Vehicle" sortKey="vehicle" onSort={requestSort} />
								<Th label="Gross (KG)" sortKey="gross" onSort={requestSort} />
								<Th label="Tare (KG)" sortKey="tare" onSort={requestSort} />
								<Th label="Dust (KG)" sortKey="dust" onSort={requestSort} />
								<Th label="Net (KG)" sortKey="net" onSort={requestSort} />
								<Th label="Actions" />
							</tr>
						</thead>
						<tbody className="bg-white divide-y divide-gray-200">
							{registerRows.length === 0 ? (
								<tr>
									<td colSpan="9" className="px-6 py-4 text-center text-gray-500">
										No waybill found for this company.
									</td>
								</tr>
							) : (
								registerRows.map((w, index) => (
									<tr key={w._id} className="hover:bg-gray-50">
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
											{index + 1}
										</td>
										<td
											onClick={() => navigate(`/waybill/${w._id}`)}
											className="cursor-pointer px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900"
										>
											{w.name}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
											{fmtDate(w.date)}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
											{w.vehicle}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
											{(w.gross || 0).toLocaleString()}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
											{(w.tare || 0).toLocaleString()}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
											{(w.dust || 0).toLocaleString()}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
											{(w.net || 0).toLocaleString()}
										</td>
										<td className="px-6 py-4 whitespace-nowrap text-sm">
											<div className="flex items-center gap-3">
												<button
													onClick={() => navigate(`/waybill/${w._id}`)}
													className="text-blue-600 hover:text-blue-800"
													title="View/Edit"
												>
													<Pencil size={18} />
												</button>
												<button
													onClick={() => handleDelete('register', w._id)}
													className="text-red-600 hover:text-red-800"
													title="Delete"
												>
													<Trash2 size={18} />
												</button>
											</div>
										</td>
									</tr>
								))
							)}
						</tbody>
					</table>
				) : (
					<table className="min-w-full divide-y divide-gray-200">
						<thead className="bg-gray-50">
							<tr>
								<Th label="S/N" />
								<Th label="Type" />
								<Th label="Customer" sortKey="name" onSort={requestSort} />
								<Th label="Date" sortKey="date" onSort={requestSort} />
								<Th label="Vehicle" sortKey="vehicle" onSort={requestSort} />
								<Th label="Deliver To" sortKey="destination" onSort={requestSort} />
								<Th label="Amount (₦)" sortKey="total" onSort={requestSort} />
								<Th label="Actions" />
							</tr>
						</thead>
						<tbody className="bg-white divide-y divide-gray-200">
							{invoiceRows.length === 0 ? (
								<tr>
									<td colSpan="8" className="px-6 py-4 text-center text-gray-500">
										No invoice found for this company.
									</td>
								</tr>
							) : (
								invoiceRows.map((inv, index) => {
									const t = invoiceType(inv);
									const editPath = `${t.path}/${inv._id}`;
									return (
										<tr key={inv._id} className="hover:bg-gray-50">
											<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
												{index + 1}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-xs">
												<span className="px-2 py-1 rounded-full bg-gray-100 text-gray-700 font-semibold">
													{t.label}
												</span>
											</td>
											<td
												onClick={() => navigate(editPath)}
												className="cursor-pointer px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900"
											>
												{inv.name}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
												{fmtDate(inv.date)}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
												{inv.vehicle}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
												{inv.destination}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-medium">
												{(inv.total || 0).toLocaleString()}
											</td>
											<td className="px-6 py-4 whitespace-nowrap text-sm">
												<div className="flex items-center gap-3">
													<button
														onClick={() => navigate(editPath)}
														className="text-blue-600 hover:text-blue-800"
														title="View/Edit"
													>
														<Pencil size={18} />
													</button>
													<button
														onClick={() => handleDelete('invoices', inv._id)}
														className="text-red-600 hover:text-red-800"
														title="Delete"
													>
														<Trash2 size={18} />
													</button>
												</div>
											</td>
										</tr>
									);
								})
							)}
						</tbody>
					</table>
				)}
			</div>
		</div>
	);
};

export default RegisterCompany;
