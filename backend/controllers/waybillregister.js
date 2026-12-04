import mongoose from 'mongoose';
import WaybillRegister from '../models/WaybillRegister.js';
import Waybill from '../models/Waybill.js';

// Normalise a companyId coming from a form: '' / 'null' / invalid -> null
export const normalizeCompanyId = (value) => {
	if (!value || value === 'null') return null;
	return mongoose.Types.ObjectId.isValid(value) ? value : null;
};

/**
 * @desc    Create Waybill
 * @route   POST /api/waybills
 */
export const createWaybill = async (req, res) => {
	try {
		const {
			name,
			vehicle,
			gross = 0,
			dust = 0,
			tare = 0,
			date,
			note,
			bundle,
			companyId,
		} = req.body;

		// Calculate gross automatically
		const net = Number(gross) - Number(dust) - Number(tare);

		const waybill = await WaybillRegister.create({
			name,
			vehicle,
			net,
			dust,
			tare,
			gross,
			date,
			note,
			bundle,
			companyId: normalizeCompanyId(companyId),
		});

		res.status(201).json({
			success: true,
			message: 'Waybill created successfully',
			data: waybill,
		});
	} catch (error) {
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

/**
 * @desc    Get All Waybills (with pagination + filtering)
 * @route   GET /api/waybills
 */
export const getWaybills = async (req, res) => {
	try {
		const { page = 1, limit, name, from, to, companyId } = req.query;

		const filter = {};

		// Filter by name
		if (name) {
			filter.name = { $regex: name, $options: 'i' };
		}

		// Filter by company
		if (companyId) {
			if (!mongoose.Types.ObjectId.isValid(companyId)) {
				return res
					.status(400)
					.json({ success: false, message: 'Invalid company id' });
			}
			filter.companyId = companyId;
		}

		// Filter by date range
		if (from && to) {
			filter.date = {
				$gte: new Date(from),
				$lte: new Date(to),
			};
		}

		let query = WaybillRegister.find(filter)
			.populate('companyId', 'name')
			.sort({ date: -1, createdAt: -1 });

		// Paginate only when a limit is supplied; otherwise return everything
		const perPage = Number(limit);
		if (perPage > 0) {
			query = query.skip((Number(page) - 1) * perPage).limit(perPage);
		}

		const [waybills, total] = await Promise.all([
			query,
			WaybillRegister.countDocuments(filter),
		]);

		res.status(200).json({
			success: true,
			total,
			page: Number(page),
			pages: perPage > 0 ? Math.ceil(total / perPage) : 1,
			data: waybills,
		});
	} catch (error) {
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

/**
 * @desc    Per-company summary of register waybills and invoices
 * @route   GET /waybill-registers/companies
 */
export const getCompanyWaybillSummary = async (req, res) => {
	try {
		const [registerStats, invoiceStats] = await Promise.all([
			WaybillRegister.aggregate([
				{ $match: { companyId: { $ne: null } } },
				{
					$group: {
						_id: '$companyId',
						waybills: { $sum: 1 },
						gross: { $sum: '$gross' },
						net: { $sum: '$net' },
						lastDate: { $max: '$date' },
					},
				},
			]),
			Waybill.aggregate([
				{ $match: { companyId: { $ne: null } } },
				{
					$group: {
						_id: '$companyId',
						invoices: { $sum: 1 },
						amount: { $sum: '$total' },
						lastDate: { $max: '$date' },
					},
				},
			]),
		]);

		const summary = {};
		registerStats.forEach(({ _id, ...rest }) => {
			summary[_id.toString()] = { ...rest };
		});
		invoiceStats.forEach(({ _id, lastDate, ...rest }) => {
			const key = _id.toString();
			const prev = summary[key] || {};
			summary[key] = {
				...prev,
				...rest,
				lastDate:
					prev.lastDate && prev.lastDate > lastDate ? prev.lastDate : lastDate,
			};
		});

		res.status(200).json({ success: true, data: summary });
	} catch (error) {
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

export const getMonthlyWaybills = async (req, res) => {
	try {
		const waybills = await WaybillRegister.aggregate([
			{
				$group: {
					_id: {
						month: { $month: '$date' },
						year: { $year: '$date' },
					},
					total: { $sum: 1 },
				},
			},
			{
				$project: {
					month: '$_id.month',
					year: '$_id.year',
					total: 1,
					_id: 0,
				},
			},
			{ $sort: { year: 1, month: 1 } }, // ensure chronological order
		]);

		res.status(200).json({
			success: true,
			data: waybills,
		});
	} catch (error) {
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};


/**
 * @desc    Get Single Waybill
 * @route   GET /api/waybills/:id
 */
export const getWaybill = async (req, res) => {
	try {
		const waybill = await WaybillRegister.findById(req.params.id).populate(
			'companyId',
			'name',
		);

		if (!waybill) {
			return res.status(404).json({
				success: false,
				message: 'Waybill not found',
			});
		}

		res.status(200).json({
			success: true,
			data: waybill,
		});
	} catch (error) {
		console.log('Error getting waybill', error);
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

/**
 * @desc    Update Waybill
 * @route   PUT /api/waybill-registers/:id
 */
export const updateWaybill = async (req, res) => {
	try {
		const waybill = await WaybillRegister.findById(req.params.id);

		if (!waybill) {
			return res.status(404).json({
				success: false,
				message: 'Waybill not found',
			});
		}

		// Apply all provided fields; net is recalculated by the pre-save hook
		Object.assign(waybill, req.body);
		if ('companyId' in req.body) {
			waybill.companyId = normalizeCompanyId(req.body.companyId);
		}

		await waybill.save(); // pre-save hook recalculates net = gross - tare - dust

		res.status(200).json({
			success: true,
			message: 'Waybill updated successfully',
			data: waybill,
		});
	} catch (error) {
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};

/**
 * @desc    Delete Waybill
 * @route   DELETE /api/waybills/:id
 */
export const deleteWaybill = async (req, res) => {
	try {
		const waybill = await WaybillRegister.findById(req.params.id);

		if (!waybill) {
			return res.status(404).json({
				success: false,
				message: 'Waybill not found',
			});
		}

		await waybill.deleteOne();

		res.status(200).json({
			success: true,
			message: 'Waybill deleted successfully',
		});
	} catch (error) {
		res.status(500).json({
			success: false,
			message: error.message,
		});
	}
};
