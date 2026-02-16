/**
 * SkillFi Firebase Integration Module
 * Handles Firestore initialization and shared data services
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getFirestore,
    collection,
    doc,
    setDoc,
    getDoc,
    updateDoc,
    query,
    where,
    getDocs,
    addDoc,
    serverTimestamp,
    orderBy,
    limit
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// --- CONFIGURATION ---
// User must populate these from their Firebase Console
// Your web app's Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCV4kJSnt7FNlKtzGDKB5GxBXc3jkCSrdw",
    authDomain: "skillfi-fe5af.firebaseapp.com",
    projectId: "skillfi-fe5af",
    storageBucket: "skillfi-fe5af.firebasestorage.app",
    messagingSenderId: "850002248516",
    appId: "1:850002248516:web:dce6f285869467fd6c0d11",
    measurementId: "G-D4CVS6REY2"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// --- SHARED DATA SERVICES ---

/**
 * User Profile Logic
 */
const UserProfile = {
    async getOrCreate(walletAddress) {
        if (!walletAddress) return null;
        const userRef = doc(db, "users", walletAddress.toLowerCase());
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
            return userSnap.data();
        } else {
            const newUser = {
                walletAddress: walletAddress.toLowerCase(),
                trustScore: 0,
                domain: null,
                role: 'borrower', // Default role
                createdAt: serverTimestamp(),
                lastUpdated: serverTimestamp()
            };
            await setDoc(userRef, newUser);
            return newUser;
        }
    },

    async update(walletAddress, data) {
        const userRef = doc(db, "users", walletAddress.toLowerCase());
        await updateDoc(userRef, {
            ...data,
            lastUpdated: serverTimestamp()
        });
    }
};

/**
 * Notifications Management
 */
const NotificationService = {
    async send(walletAddress, title, message, type = 'info') {
        return await addDoc(collection(db, "notifications"), {
            wallet: walletAddress.toLowerCase(),
            title,
            message,
            type,
            read: false,
            timestamp: serverTimestamp()
        });
    },

    async getUnread(walletAddress) {
        const q = query(
            collection(db, "notifications"),
            where("wallet", "==", walletAddress.toLowerCase()),
            where("read", "==", false),
            orderBy("timestamp", "desc")
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    },

    async markAsRead(notificationId) {
        const ref = doc(db, "notifications", notificationId);
        await updateDoc(ref, { read: true });
    }
};

/**
 * Lender Management
 */
const LenderService = {
    async getProfile(walletAddress) {
        const ref = doc(db, "lenders", walletAddress.toLowerCase());
        const snap = await getDoc(ref);
        if (snap.exists()) return snap.data();

        const newLender = {
            wallet: walletAddress.toLowerCase(),
            totalDeposited: 0,
            totalEarnings: 0,
            lastActivity: serverTimestamp()
        };
        await setDoc(ref, newLender);
        return newLender;
    },

    async updateStats(walletAddress, depositDelta, earningDelta = 0) {
        const ref = doc(db, "lenders", walletAddress.toLowerCase());
        const profile = await this.getProfile(walletAddress);
        await updateDoc(ref, {
            totalDeposited: (profile.totalDeposited || 0) + depositDelta,
            totalEarnings: (profile.totalEarnings || 0) + earningDelta,
            lastActivity: serverTimestamp()
        });
    }
};

/**
 * Assessment Records
 */
const AssessmentService = {
    async startSession(walletAddress) {
        return await addDoc(collection(db, "assessments"), {
            wallet: walletAddress.toLowerCase(),
            status: 'in-progress',
            startTime: serverTimestamp()
        });
    },

    async completeSession(sessionId, walletAddress, data) {
        const docRef = doc(db, "assessments", sessionId);
        await updateDoc(docRef, {
            ...data,
            status: 'completed',
            endTime: serverTimestamp()
        });

        // Update User Trust Score
        if (data.score !== undefined) {
            await UserProfile.update(walletAddress, { trustScore: data.score });

            // Log reputation history
            await addDoc(collection(db, "reputation_history"), {
                wallet: walletAddress.toLowerCase(),
                newScore: data.score,
                reason: "Assessment Completed",
                timestamp: serverTimestamp()
            });

            await NotificationService.send(walletAddress, "Assessment Complete", `Your Trust Score is now ${data.score}!`, 'success');
        }
    }
};

/**
 * Loan Management
 */
const LoanService = {
    async requestLoan(walletAddress, amount, purpose) {
        const docRef = await addDoc(collection(db, "loans"), {
            borrower: walletAddress.toLowerCase(),
            amount,
            purpose,
            status: 'pending',
            createdAt: serverTimestamp(),
            emiPaid: 0,
            txHash: null
        });

        await NotificationService.send(walletAddress, "Proposal Submitted", `Loan request for $${amount} is pending approval.`);
        return docRef;
    },

    async payEMI(loanId, walletAddress, amount) {
        const loanRef = doc(db, "loans", loanId);
        const loanSnap = await getDoc(loanRef);
        const loanData = loanSnap.data();

        const newEmiPaid = (loanData.emiPaid || 0) + 1;

        // Log repayment
        await addDoc(collection(db, "repayments"), {
            loanId,
            borrower: walletAddress.toLowerCase(),
            amount,
            timestamp: serverTimestamp(),
            emiNumber: newEmiPaid
        });

        // Update loan
        await updateDoc(loanRef, {
            emiPaid: newEmiPaid,
            status: newEmiPaid >= 12 ? 'repaid' : 'active' // Assuming 12 months for now
        });

        // Reward Borrower
        const user = await UserProfile.getOrCreate(walletAddress);
        const newScore = (user.trustScore || 0) + 5; // +5 points per repayment
        await UserProfile.update(walletAddress, {
            trustScore: newScore,
            repaymentCount: (user.repaymentCount || 0) + 1
        });

        await NotificationService.send(walletAddress, "Payment Successful", `EMI #${newEmiPaid} received. Trust Score +5!`, 'success');

        return { success: true, newScore };
    },

    async getHistory(walletAddress) {
        const q = query(
            collection(db, "loans"),
            where("borrower", "==", walletAddress.toLowerCase()),
            orderBy("createdAt", "desc")
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    },

    async getActive(walletAddress) {
        const q = query(
            collection(db, "loans"),
            where("borrower", "==", walletAddress.toLowerCase()),
            where("status", "==", "active"),
            limit(1)
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.empty ? null : { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() };
    },

    async getPending(walletAddress) {
        const q = query(
            collection(db, "loans"),
            where("borrower", "==", walletAddress.toLowerCase()),
            where("status", "==", "pending")
        );
        const querySnapshot = await getDocs(q);
        return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
};

export { db, UserProfile, AssessmentService, LoanService, NotificationService, LenderService };
