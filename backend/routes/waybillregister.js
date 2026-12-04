import express from 'express';
import {
	createWaybill,
	getWaybill,
	getWaybills,
	updateWaybill,
	deleteWaybill,
	getMonthlyWaybills,
	getCompanyWaybillSummary,
} from '../controllers/waybillregister.js';

const router = express.Router();

router.post('/', createWaybill);
router.get('/', getWaybills);
router.get('/monthly', getMonthlyWaybills);
router.get('/companies', getCompanyWaybillSummary);
router.get('/:id', getWaybill);
router.put('/:id', updateWaybill);
router.delete('/:id', deleteWaybill);

export default router;
