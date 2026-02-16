import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.routes.js';
import testRoutes from './routes/test.routes.js';
import loanRoutes from './routes/loan.routes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000; // Using 3000 to avoid conflict if frontend uses 5500/8000

app.use(cors({
    origin: '*', // Allow all for demo (specifically 127.0.0.1:5500 and localhost:5500)
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Routes
app.use('/auth', authRoutes);
app.use('/test', testRoutes);
app.use('/loan', loanRoutes);

// Health Check
app.get('/', (req, res) => {
    res.json({ status: 'SkillFi Protocol Node Active', version: '2.0.0-beta' });
});

app.listen(PORT, () => {
    console.log(`SkillFi Oracle running on http://localhost:${PORT}`);
});
