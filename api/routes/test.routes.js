import express from 'express';
import * as TestController from '../controllers/test.controller.js';

const router = express.Router();

router.post('/start', TestController.startTest);
router.get('/question', TestController.getQuestion);
router.post('/submit', TestController.submitTest);
router.post('/sign-result', TestController.signResult);

export default router;
