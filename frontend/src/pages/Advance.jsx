import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import AuthContext from '../context/authContext.jsx';
import { fetchAdvanceAccount } from '../hooks/axiosApis.js';
import getError from '../hooks/getError.js';
import toast from 'react-hot-toast';
import Loader from '../components/Loader.jsx';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { IoMdOptions } from 'react-icons/io';
import { FaPlus, FaMinus } from 'react-icons/fa6';
import { SiMicrosoftexcel } from 'react-icons/si';
import { useDownloadExcel } from 'react-export-table-to-excel';
import {
	formatDateWat,
	toInputDateWat,
	todayInputWat,
} from '../utils/watDate';
import AdvanceCreditModal from '../components/modals/AdvanceCreditModal.jsx';
import AdvanceDebitModal from '../components/modals/AdvanceDebitModal.jsx';
import AdvanceEditModal from '../components/modals/AdvanceEditModal.jsx';
import AdvanceDeleteModal from '../components/modals/AdvanceDeleteModal.jsx';
import { PencilLine, Trash2, Eye, FileDown } from 'lucide-react';
import logoPng from '../assets/logo.png';
import sealPng from '../assets/seal.png';
import loadImageAsBase64 from '../hooks/loadImageAsBase64.js';
import loadImageScaled from '../hooks/loadImageScaled.js';
import { buildAdvancePdf, advancePdfFileName } from '../utils/advancePdf';

const Advance = () => {
	const { user } = useContext(AuthContext);
	const { id } = useParams(); // customerId
	const navigate = useNavigate();
	const tableRef = useRef(null);

	const [showCredit, setShowCredit] = useState(false);
	const [showDebit, setShowDebit] = useState(false);
	const [showEdit, setShowEdit] = useState(false);
	const [showDelete, setShowDelete] = useState(false);
	const [selectedTx, setSelectedTx] = useState(null);
	const [detailTx, setDetailTx] = useState(null);

	const { data, isLoading, error } = useQuery({
		queryKey: ['advance', id],
		queryFn: () => fetchAdvanceAccount({ token: user?.token, id }),
	});

	useEffect(() => {
		if (error) {
			const message = getError(error);
			toast.error(message);
		}
	}, [error]);

	const transactions = useMemo(
		() => data?.account?.transactions ?? [],
		[data],
	);
	const balance = data?.account?.balance ?? 0;
	const customer = data?.customer;

	// Sort ascending by date for display
	const sorted = [...transactions].sort(
		(a, b) => new Date(a.date) - new Date(b.date),
	);

	// ── Period filter: all | month | year | range (WAT calendar days) ──
	const today = todayInputWat();
	const [filterMode, setFilterMode] = useState('all');
	const [month, setMonth] = useState(today.slice(0, 7)); // yyyy-MM
	const [year, setYear] = useState(today.slice(0, 4)); // yyyy
	const [startDate, setStartDate] = useState(`${today.slice(0, 7)}-01`);
	const [endDate, setEndDate] = useState(today);

	const years = useMemo(() => {
		const set = new Set([today.slice(0, 4)]);
		transactions.forEach((t) => {
			const d = toInputDateWat(t.date);
			if (d) set.add(d.slice(0, 4));
		});
		return [...set].sort().reverse();
	}, [transactions, today]);

	// Inclusive yyyy-MM-dd bounds + a human label for the active filter
	const period = useMemo(() => {
		if (filterMode === 'month' && month) {
			const [y, m] = month.split('-');
			return {
				from: `${month}-01`,
				to: `${month}-31`,
				label: formatDateWat(new Date(Number(y), Number(m) - 1, 15), 'MMMM yyyy'),
				suffix: month,
			};
		}
		if (filterMode === 'year' && year) {
			return { from: `${year}-01-01`, to: `${year}-12-31`, label: `Year ${year}`, suffix: year };
		}
		if (filterMode === 'range' && (startDate || endDate)) {
			const from = startDate || '0000-01-01';
			const to = endDate || '9999-12-31';
			const fmt = (d) => formatDateWat(`${d}T12:00:00`, 'd MMM yyyy');
			return {
				from,
				to,
				label: `${startDate ? fmt(startDate) : 'Start'} - ${endDate ? fmt(endDate) : 'Today'}`,
				suffix: `${startDate || 'start'}_to_${endDate || 'today'}`,
			};
		}
		return null;
	}, [filterMode, month, year, startDate, endDate]);

	const rangeInvalid =
		filterMode === 'range' && startDate && endDate && startDate > endDate;

	// Transactions in the period, with opening (carried forward) and closing balances
	const { visible, opening, closing } = useMemo(() => {
		if (!period) return { visible: sorted, opening: 0, closing: balance };
		const day = (t) => toInputDateWat(t.date);
		const before = sorted.filter((t) => day(t) < period.from);
		const inside = sorted.filter((t) => {
			const d = day(t);
			return d >= period.from && d <= period.to;
		});
		const openingBal = before.length ? Number(before[before.length - 1].balance) || 0 : 0;
		const closingBal = inside.length
			? Number(inside[inside.length - 1].balance) || 0
			: openingBal;
		return { visible: inside, opening: openingBal, closing: closingBal };
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [period, transactions, balance]);

	const totalDebit = visible.reduce((s, t) => s + (Number(t.debit) || 0), 0);
	const totalCredit = visible.reduce((s, t) => s + (Number(t.credit) || 0), 0);

	const { onDownload } = useDownloadExcel({
		currentTableRef: tableRef.current,
		filename: `${customer?.name || 'advance'} advance account`,
		sheet: 'Advance',
	});

	const [pdfLoading, setPdfLoading] = useState(false);
	const handleDownloadPdf = async () => {
		if (rangeInvalid) {
			toast.error('Start date must be before end date');
			return;
		}
		if (!visible.length) {
			toast.error(
				period ? `No transactions in ${period.label}` : 'No transactions to export',
			);
			return;
		}
		setPdfLoading(true);
		try {
			const [logo, seal] = await Promise.all([
				loadImageAsBase64(logoPng).catch(() => ''),
				loadImageScaled(sealPng, 600),
			]);
			const doc = buildAdvancePdf({
				customer,
				transactions: visible,
				balance: closing,
				logo,
				seal,
				period: period ? { label: period.label, opening } : undefined,
			});
			doc.save(advancePdfFileName(customer, period?.suffix));
		} catch (err) {
			console.error(err);
			toast.error('Failed to generate PDF');
		} finally {
			setPdfLoading(false);
		}
	};

	const openEdit = (tx) => {
		setSelectedTx(tx);
		setShowEdit(true);
	};

	const openDelete = (tx) => {
		setSelectedTx(tx);
		setShowDelete(true);
	};

	const toggleDetail = (tx) => {
		setDetailTx((prev) => (prev?._id === tx._id ? null : tx));
	};

	return (
		<>
			<main className="w-full py-3 pl-7 pr-5 gap-5 flex flex-col space-y-3">
				{/* ── Header ── */}
				<div className="flex justify-between items-start">
					<div>
						<h4 className="font-semibold text-lg text-primary">
							Advance Account
						</h4>
						<ul className="text-tiny font-medium flex items-center space-x-2 text-text3">
							<li>
								<Link to="/companies" className="hover:text-blue-500">
									Companies
								</Link>
							</li>
							<li className="flex items-center">
								<span className="inline-block bg-blue-500/60 w-[4px] h-[4px] rounded-full" />
							</li>
							<li>
								<Link
									to={`/companies/${id}`}
									className="capitalize text-blue-500 hover:text-blue-500/50"
								>
									{customer?.name || '…'}
								</Link>
							</li>
							<li className="flex items-center">
								<span className="inline-block bg-blue-500/60 w-[4px] h-[4px] rounded-full" />
							</li>
							<li className="text-gray-500">Advance</li>
						</ul>
					</div>

					{/* ── Options menu ── */}
					<Menu as="div" className="relative ml-1">
						<MenuButton className="pl-3 py-2 px-2 flex items-center gap-1 rounded text-sm text-white bg-blue-500 hover:bg-blue-400 font-normal pr-3 whitespace-nowrap">
							<IoMdOptions />
							<span>Options</span>
						</MenuButton>
						<MenuItems
							transition
							className="absolute right-0 z-10 mt-0 w-48 origin-top-right rounded-md bg-white py-1 shadow-lg ring-1 ring-black/5 transition focus:outline-none data-[closed]:scale-95 data-[closed]:transform data-[closed]:opacity-0 data-[enter]:duration-100 data-[leave]:duration-75 data-[enter]:ease-out data-[leave]:ease-in"
						>
							<MenuItem
								as="button"
								className="pl-3 py-2 px-2 flex w-full items-center gap-2 rounded text-sm text-gray-700 hover:bg-green-100 font-normal"
								onClick={() => setShowCredit(true)}
							>
								<FaPlus className="text-green-500" />
								New Credit
							</MenuItem>
							<MenuItem
								as="button"
								className="pl-3 py-2 px-2 flex w-full items-center gap-2 rounded text-sm text-gray-700 hover:bg-red-100 font-normal"
								onClick={() => setShowDebit(true)}
							>
								<FaMinus className="text-red-500" />
								New Debit
							</MenuItem>
							<MenuItem
								as="button"
								className="pl-3 py-2 px-2 flex w-full items-center gap-2 rounded text-sm text-gray-700 hover:bg-green-100 font-normal"
								onClick={onDownload}
							>
								<SiMicrosoftexcel className="text-green-600" />
								Export Excel
							</MenuItem>
							<MenuItem
								as="button"
								disabled={pdfLoading}
								className="pl-3 py-2 px-2 flex w-full items-center gap-2 rounded text-sm text-gray-700 hover:bg-blue-100 font-normal disabled:opacity-50"
								onClick={handleDownloadPdf}
							>
								<FileDown size={16} className="text-blue-600" />
								{pdfLoading ? 'Generating...' : 'Download PDF'}
							</MenuItem>
						</MenuItems>
					</Menu>
				</div>

				{/* ── Balance card ── */}
				<div className="md:flex justify-start gap-2">
					<div className="p-5 mb-4 bg-white flex flex-col md:max-w-xs w-full rounded-xl gap-2 border border-[#E7E7E7] hover:shadow-xl cursor-default">
						<div className="flex justify-between">
							<span className="text-[#637381] text-sm font-medium">
								Advance Balance
							</span>
							<div className="flex gap-1 items-center">
								<span
									className={`text-xs font-semibold ${
										balance >= 0 ? 'text-green-500' : 'text-red-500'
									}`}
								>
									{balance >= 0 ? 'Credit' : 'Debit'}
								</span>
							</div>
						</div>
						<div className="flex gap-4 justify-between flex-nowrap items-center">
							<span
								className={`text-xl font-bold whitespace-nowrap ${
									balance >= 0 ? 'text-gray-800' : 'text-red-500'
								}`}
							>
								₦ {Math.abs(balance).toLocaleString()}
							</span>
							<img
								src="/assets/admin/dashboard/graph1.svg"
								className="w-10 h-10"
								alt="graph"
							/>
						</div>
					</div>

					{/* Quick-action buttons (mobile-friendly shortcut) */}
					<div className="flex md:flex-col gap-2 mb-4 md:justify-center">
						<button
							onClick={() => setShowCredit(true)}
							className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 text-white text-sm font-medium rounded-lg transition-colors"
						>
							<FaPlus className="text-xs" /> New Credit
						</button>
						<button
							onClick={() => setShowDebit(true)}
							className="flex items-center gap-2 px-4 py-2 bg-red-500 hover:bg-red-600 text-white text-sm font-medium rounded-lg transition-colors"
						>
							<FaMinus className="text-xs" /> New Debit
						</button>
					</div>
				</div>


				{/* ── Period filter ── */}
				<div className="bg-white rounded-xl border border-[#E7E7E7] p-4 flex flex-wrap items-end gap-3">
					<div>
						<p className="text-xs font-medium text-gray-500 mb-1">Show</p>
						<div className="flex rounded-lg border border-gray-200 overflow-hidden text-sm">
							{[
								['all', 'All'],
								['month', 'Monthly'],
								['year', 'Yearly'],
								['range', 'Date range'],
							].map(([key, label]) => (
								<button
									key={key}
									onClick={() => setFilterMode(key)}
									className={`px-3 py-2 ${
										filterMode === key
											? 'bg-blue-500 text-white'
											: 'bg-white text-gray-700 hover:bg-gray-50'
									}`}
								>
									{label}
								</button>
							))}
						</div>
					</div>
					{filterMode === 'month' && (
						<div>
							<p className="text-xs font-medium text-gray-500 mb-1">Month</p>
							<input
								type="month"
								value={month}
								onChange={(e) => setMonth(e.target.value)}
								className="h-[38px] rounded-md border border-gray-200 px-2 text-sm"
							/>
						</div>
					)}
					{filterMode === 'year' && (
						<div>
							<p className="text-xs font-medium text-gray-500 mb-1">Year</p>
							<select
								value={year}
								onChange={(e) => setYear(e.target.value)}
								className="h-[38px] rounded-md border border-gray-200 px-2 text-sm bg-white"
							>
								{years.map((y) => (
									<option key={y} value={y}>
										{y}
									</option>
								))}
							</select>
						</div>
					)}
					{filterMode === 'range' && (
						<>
							<div>
								<p className="text-xs font-medium text-gray-500 mb-1">From</p>
								<input
									type="date"
									value={startDate}
									max={endDate || undefined}
									onChange={(e) => setStartDate(e.target.value)}
									className="h-[38px] rounded-md border border-gray-200 px-2 text-sm"
								/>
							</div>
							<div>
								<p className="text-xs font-medium text-gray-500 mb-1">To</p>
								<input
									type="date"
									value={endDate}
									min={startDate || undefined}
									onChange={(e) => setEndDate(e.target.value)}
									className="h-[38px] rounded-md border border-gray-200 px-2 text-sm"
								/>
							</div>
						</>
					)}
					<button
						onClick={handleDownloadPdf}
						disabled={pdfLoading || rangeInvalid}
						className="h-[38px] flex items-center gap-2 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
					>
						<FileDown size={16} />
						{pdfLoading ? 'Generating...' : 'Download PDF'}
					</button>
					{period && (
						<div className="w-full flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 pt-1">
							<span>
								<strong className="text-gray-800">{period.label}</strong> ·{' '}
								{visible.length} entr{visible.length === 1 ? 'y' : 'ies'}
							</span>
							<span>
								Opening:{' '}
								<strong className={opening < 0 ? 'text-red-500' : 'text-gray-800'}>
									₦ {opening.toLocaleString()}
								</strong>
							</span>
							<span>
								Closing:{' '}
								<strong className={closing < 0 ? 'text-red-500' : 'text-gray-800'}>
									₦ {closing.toLocaleString()}
								</strong>
							</span>
						</div>
					)}
					{rangeInvalid && (
						<p className="w-full text-sm text-red-500">
							Start date must be before end date.
						</p>
					)}
				</div>

				{/* ── Ledger table ── */}
				<div className="bg-white rounded-xl border border-[#E7E7E7] overflow-x-auto">
					<table ref={tableRef} className="min-w-full text-sm text-left">
						<thead className="bg-gray-50 border-b border-gray-200">
							<tr>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
									#
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
									Date
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
									Company
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">
									Description
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap text-right">
									Debit (₦)
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap text-right">
									Credit (₦)
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap text-right">
									Balance (₦)
								</th>
								<th className="px-4 py-3 font-semibold text-gray-600 whitespace-nowrap text-center">
									Actions
								</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-gray-100">
							{visible.length === 0 && period && (
								<tr>
									<td
										colSpan={8}
										className="px-4 py-10 text-center text-gray-400 text-sm"
									>
										No transactions in {period.label}.
									</td>
								</tr>
							)}
							{visible.length === 0 && !period && (
								<tr>
									<td
										colSpan={8}
										className="px-4 py-10 text-center text-gray-400 text-sm"
									>
										No transactions yet. Use{' '}
										<button
											onClick={() => setShowCredit(true)}
											className="text-green-500 underline"
										>
											New Credit
										</button>{' '}
										or{' '}
										<button
											onClick={() => setShowDebit(true)}
											className="text-red-500 underline"
										>
											New Debit
										</button>{' '}
										to add the first entry.
									</td>
								</tr>
							)}
							{period && visible.length > 0 && (
								<tr className="bg-gray-50/70 italic text-gray-500">
									<td className="px-4 py-2" />
									<td className="px-4 py-2" colSpan={3}>
										Opening balance brought forward
									</td>
									<td className="px-4 py-2" />
									<td className="px-4 py-2" />
									<td
										className={`px-4 py-2 text-right font-semibold ${
											opening < 0 ? 'text-red-500' : 'text-gray-700'
										}`}
									>
										{opening < 0 ? '-' : ''}
										{Math.abs(opening).toLocaleString()}
									</td>
									<td />
								</tr>
							)}
							{visible.map((tx, index) => (
								<>
									<tr
										key={tx._id}
										className="hover:bg-blue-50/40 cursor-pointer transition-colors"
									>
										<td className="px-4 py-3 text-gray-500">{index + 1}</td>
										<td className="px-4 py-3 whitespace-nowrap">
											{formatDateWat(tx.date, 'd MMM yyyy')}
										</td>
										<td className="px-4 py-3 whitespace-nowrap font-medium">
											{customer?.name || '—'}
										</td>
										<td className="px-4 py-3 max-w-[220px] truncate">
											{tx.description || '—'}
										</td>
										<td className="px-4 py-3 text-right">
											{tx.debit > 0 ? (
												<span className="text-red-500 font-medium">
													{tx.debit.toLocaleString()}
												</span>
											) : (
												<span className="text-gray-300">—</span>
											)}
										</td>
										<td className="px-4 py-3 text-right">
											{tx.credit > 0 ? (
												<span className="text-green-600 font-medium">
													{tx.credit.toLocaleString()}
												</span>
											) : (
												<span className="text-gray-300">—</span>
											)}
										</td>
										<td
											className={`px-4 py-3 text-right font-semibold whitespace-nowrap ${
												tx.balance < 0 ? 'text-red-500' : 'text-gray-800'
											}`}
										>
											{tx.balance < 0 ? '-' : ''}
											{Math.abs(tx.balance).toLocaleString()}
										</td>
										<td className="px-4 py-3">
											<div className="flex items-center justify-center gap-2">
												<button
													title="Details"
													onClick={() => toggleDetail(tx)}
													className="p-1.5 rounded-md text-blue-400 hover:bg-blue-100 transition-colors"
												>
													<Eye size={15} />
												</button>
												<button
													title="Edit"
													onClick={() => openEdit(tx)}
													className="p-1.5 rounded-md text-yellow-500 hover:bg-yellow-100 transition-colors"
												>
													<PencilLine size={15} />
												</button>
												<button
													title="Delete"
													onClick={() => openDelete(tx)}
													className="p-1.5 rounded-md text-red-400 hover:bg-red-100 transition-colors"
												>
													<Trash2 size={15} />
												</button>
											</div>
										</td>
									</tr>
									{/* Expandable detail row */}
									{detailTx?._id === tx._id && (
										<tr key={`${tx._id}-detail`} className="bg-blue-50/60">
											<td colSpan={8} className="px-6 py-3">
												<div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
													<div>
														<span className="text-gray-500 font-medium block">
															Date
														</span>
														<span>{formatDateWat(tx.date, 'd MMM yyyy')}</span>
													</div>
													<div>
														<span className="text-gray-500 font-medium block">
															Type
														</span>
														<span
															className={
																tx.credit > 0
																	? 'text-green-600 font-semibold'
																	: 'text-red-500 font-semibold'
															}
														>
															{tx.credit > 0 ? 'Credit' : 'Debit'}
														</span>
													</div>
													<div>
														<span className="text-gray-500 font-medium block">
															Amount
														</span>
														<span>
															₦ {(tx.credit || tx.debit).toLocaleString()}
														</span>
													</div>
													<div>
														<span className="text-gray-500 font-medium block">
															Balance After
														</span>
														<span
															className={
																tx.balance < 0
																	? 'text-red-500'
																	: 'text-gray-800'
															}
														>
															₦ {tx.balance.toLocaleString()}
														</span>
													</div>
													{tx.description && (
														<div className="col-span-2">
															<span className="text-gray-500 font-medium block">
																Description
															</span>
															<span>{tx.description}</span>
														</div>
													)}
													{tx.remark && (
														<div className="col-span-2">
															<span className="text-gray-500 font-medium block">
																Remark
															</span>
															<span>{tx.remark}</span>
														</div>
													)}
												</div>
											</td>
										</tr>
									)}
								</>
							))}
						</tbody>
						{visible.length > 0 && (
							<tfoot className="border-t-2 border-gray-200 bg-gray-50">
								<tr>
									<td
										colSpan={4}
										className="px-4 py-3 font-semibold text-gray-700"
									>
										{period ? `Totals (${period.label})` : 'Totals'}
									</td>
									<td className="px-4 py-3 text-right font-semibold text-red-500">
										{totalDebit.toLocaleString()}
									</td>
									<td className="px-4 py-3 text-right font-semibold text-green-600">
										{totalCredit.toLocaleString()}
									</td>
									<td
										className={`px-4 py-3 text-right font-bold ${
											closing < 0 ? 'text-red-500' : 'text-gray-800'
										}`}
									>
										{closing < 0 ? '-' : ''}
										{Math.abs(closing).toLocaleString()}
									</td>
									<td />
								</tr>
							</tfoot>
						)}
					</table>
				</div>
			</main>

			{/* ── Modals ── */}
			<AdvanceCreditModal
				show={showCredit}
				setShow={setShowCredit}
				customerId={id}
			/>
			<AdvanceDebitModal
				show={showDebit}
				setShow={setShowDebit}
				customerId={id}
			/>
			{selectedTx && (
				<>
					<AdvanceEditModal
						show={showEdit}
						setShow={setShowEdit}
						customerId={id}
						transaction={selectedTx}
					/>
					<AdvanceDeleteModal
						show={showDelete}
						setShow={setShowDelete}
						customerId={id}
						transaction={selectedTx}
					/>
				</>
			)}

			{isLoading && <Loader />}
		</>
	);
};

export default Advance;
