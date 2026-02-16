import express from 'express';
import * as AuthController from '../controllers/auth.controller.js';

const router = express.Router();

// Mock Auth routes
router.post('/login', AuthController.login);
router.post('/verify', AuthController.verifyWallet);

export default router;
