import express from 'express';
import * as LoanController from '../controllers/loan.controller.js';

const router = express.Router();

router.get('/status/:userId', LoanController.getStatus);
router.post('/request', LoanController.requestLoan);
router.post('/repay', LoanController.repayLoan);
router.get('/history/:userId', LoanController.getHistory);

export default router;
