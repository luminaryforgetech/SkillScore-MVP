import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const questionsPath = path.join(__dirname, '../data/questions.json');

// In-memory session store (Mock Database)
const sessions = {};

export const startTest = (req, res) => {
    const { userId } = req.body;
    const sessionId = Date.now().toString();

    // Load questions
    const questionsRaw = fs.readFileSync(questionsPath);
    const questions = JSON.parse(questionsRaw);

    sessions[sessionId] = {
        userId,
        startTime: Date.now(),
        questions: questions,
        currentIndex: 0,
        answers: [],
        score: 0
    };

    res.json({
        success: true,
        sessionId,
        totalQuestions: questions.length
    });
};

export const getQuestion = (req, res) => {
    const { sessionId } = req.query;
    const session = sessions[sessionId];

    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.currentIndex >= session.questions.length) {
        return res.json({ completed: true });
    }

    const q = session.questions[session.currentIndex];
    // Don't send correct index to frontend
    res.json({
        id: q.id,
        text: q.text,
        options: q.options,
        timeLimit: q.timeLimit
    });
};

export const submitTest = (req, res) => {
    const { sessionId, answerIndex } = req.body;
    const session = sessions[sessionId];

    if (!session) return res.status(404).json({ error: 'Session not found' });

    const currentQ = session.questions[session.currentIndex];
    const isCorrect = currentQ.correctIndex === answerIndex;

    if (isCorrect) session.score += 20; // 5 questions * 20 = 100

    session.currentIndex++;

    const nextExists = session.currentIndex < session.questions.length;

    res.json({
        success: true,
        correct: isCorrect,
        next: nextExists,
        currentScore: session.score
    });
};

export const signResult = (req, res) => {
    const { walletAddress, score, sessionId } = req.body;

    // In production, we would verify the sessionId and score match our database
    // For demo, we just sign whatever is sent to allow minting flow

    // Simple mock signature
    const signature = `0x${Math.random().toString(36).substring(2)}...signed_by_oracle`;

    res.json({
        success: true,
        signature: signature,
        message: 'Score Verified by SkillFi Oracle'
    });
};
