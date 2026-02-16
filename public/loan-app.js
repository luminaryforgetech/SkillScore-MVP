import { LoanService, UserProfile, AssessmentService } from './firebase.js';

const APP_KEY = 'skillfi_loan_';
const KEYS = {
    CURRENT_USER: `${APP_KEY}current_user`
};

const CONTRACT_ADDRESS = '0xBDb0b5f934f74F72AB3dBA436EfEFF882Cc5139a';

const Service = {
    API_URL: 'http://localhost:3000',

    async init() {
        // Firebase handles most init via imports
        console.log("SkillFi Service Initialized with Firebase");
    },

    async getCurrentUser() {
        const wallet = localStorage.getItem('skillfi_wallet');
        if (!wallet) return null;

        try {
            const user = await UserProfile.getOrCreate(wallet);
            return {
                id: wallet,
                name: "SkillFi User",
                creditScore: user.trustScore || 0,
                repaymentCount: user.repaymentCount || 0,
                currentTier: (user.trustScore >= 70) ? 'VERIFIED' : 'ENTRY'
            };
        } catch (e) {
            console.warn("UserProfile fetch failed", e);
            return { id: wallet, name: "User", creditScore: 0, repaymentCount: 0, currentTier: 'ENTRY' };
        }
    },

    logout() {
        localStorage.removeItem('skillfi_wallet');
        window.location.href = 'index.html';
    },

    getContractAddress() {
        return CONTRACT_ADDRESS;
    },

    // --- Firestore Driven Operations ---

    async getLoans() {
        const wallet = localStorage.getItem('skillfi_wallet');
        return await LoanService.getHistory(wallet);
    },

    async requestLoan(amount, purpose) {
        const wallet = localStorage.getItem('skillfi_wallet');
        try {
            const loanDoc = await LoanService.requestLoan(wallet, amount, purpose);
            return {
                success: true,
                message: 'Proposal Submitted to Firestore',
                loanId: loanDoc.id
            };
        } catch (e) {
            console.error("Loan request failed", e);
            return { success: false, message: e.message };
        }
    },

    async getActiveLoan(userId) {
        // userId is wallet address in our new schema
        return await LoanService.getActive(userId);
    },

    async getPendingLoans() {
        const wallet = localStorage.getItem('skillfi_wallet');
        return await LoanService.getPending(wallet);
    },

    async getLastLoans(userId) {
        return await LoanService.getHistory(userId);
    },

    async payEMI(loanId) {
        const wallet = localStorage.getItem('skillfi_wallet');
        try {
            const res = await LoanService.payEMI(loanId, wallet, 100);
            return { success: true, message: 'Payment Successful! Trust Score Updated.', ...res };
        } catch (e) {
            console.error("Payment failed", e);
            return { success: false, message: e.message };
        }
    }
};

// --- UI Helpers ---
const UI = {
    showToast: (message, type = 'success') => {
        if (window.showToast) {
            window.showToast(message, type);
        } else {
            alert(message);
        }
    },

    requireAuth: async () => {
        const user = await Service.getCurrentUser();
        if (!user) {
            window.location.href = 'wallet.html';
            return null;
        }
        return user;
    }
};

window.App = { Service, UI };
