// In-memory Loan Store (Mock Database)
// Structure: { userId: [ { id, amount, status, ... } ] }
const loans = {};

export const getStatus = (req, res) => {
    const { userId } = req.params;
    const userLoans = loans[userId] || [];

    // Find active loan
    const active = userLoans.find(l => l.status === 'ACTIVE');
    const pending = userLoans.find(l => l.status === 'PENDING');

    res.json({
        active,
        pending,
        totalLoans: userLoans.length
    });
};

export const requestLoan = (req, res) => {
    const { userId, amount, purpose } = req.body;

    if (!loans[userId]) loans[userId] = [];

    // Check existing
    if (loans[userId].some(l => l.status === 'ACTIVE')) {
        return res.status(400).json({ error: 'Active loan already exists' });
    }

    // Mock Logic: If amount < 1000, Auto Approve
    const status = amount < 1000 ? 'ACTIVE' : 'PENDING';

    const newLoan = {
        id: Date.now().toString(),
        userId,
        amount,
        purpose,
        status,
        createdAt: new Date().toISOString(),
        repayments: []
    };

    if (status === 'ACTIVE') {
        // Generate repayment schedule
        const amountDue = amount * 1.05; // 5% interest
        newLoan.repayments.push({
            id: Date.now() + '_r',
            amountDue,
            dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
            status: 'PENDING'
        });
    }

    loans[userId].push(newLoan);

    res.json({
        success: true,
        loan: newLoan,
        message: status === 'ACTIVE' ? 'Loan Auto-Approved' : 'Loan Under Review'
    });
};

export const repayLoan = (req, res) => {
    const { userId, loanId, repaymentId } = req.body;

    const userLoans = loans[userId];
    if (!userLoans) return res.status(404).json({ error: 'No loans found' });

    const loan = userLoans.find(l => l.id === loanId);
    if (!loan) return res.status(404).json({ error: 'Loan not found' });

    const repayment = loan.repayments.find(r => r.id === repaymentId);
    if (!repayment) return res.status(404).json({ error: 'Repayment not found' });

    // Process Payment
    repayment.status = 'PAID';
    repayment.paidAt = new Date().toISOString();

    // Check completion
    const allPaid = loan.repayments.every(r => r.status === 'PAID');
    if (allPaid) {
        loan.status = 'COMPLETED';
        loan.completedAt = new Date().toISOString();
    }

    res.json({
        success: true,
        loanStatus: loan.status
    });
};

export const getHistory = (req, res) => {
    const { userId } = req.params;
    res.json(loans[userId] || []);
};
