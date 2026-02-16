/**
 * Firestore Connectivity Test Script
 * Verifies read/write operations by inserting and retrieving a test document.
 */

import { db } from './firebase.js';
import {
    collection,
    addDoc,
    getDoc,
    doc,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

async function testDB() {
    const statusEl = document.getElementById('status-text');
    const logEl = document.getElementById('log-content');

    const log = (msg, type = 'info') => {
        const time = new Date().toLocaleTimeString();
        const color = type === 'error' ? 'text-red-500' : type === 'success' ? 'text-brand' : 'text-white/60';
        logEl.innerHTML += `<div class="font-mono text-xs mb-1 ${color}">[${time}] ${msg}</div>`;
        logEl.scrollTop = logEl.scrollHeight;
        console.log(`[Firestore Test] ${msg}`);
    };

    try {
        log("Starting Firestore connectivity test...");
        statusEl.innerText = "Testing...";
        statusEl.className = "text-yellow-500";

        // 1. Insert Data
        log("Attempting to write to 'test' collection...");
        const startTime = Date.now();
        const docRef = await addDoc(collection(db, "test"), {
            message: "Connectivity Test",
            timestamp: serverTimestamp(),
            userAgent: navigator.userAgent
        });
        const writeLatency = Date.now() - startTime;
        log(`Write successful! Doc ID: ${docRef.id} (${writeLatency}ms)`, 'success');

        // 2. Read Data Back
        log("Attempting to read document back...");
        const readStartTime = Date.now();
        const docSnap = await getDoc(doc(db, "test", docRef.id));
        const readLatency = Date.now() - readStartTime;

        if (docSnap.exists()) {
            log(`Read successful! Data verified. (${readLatency}ms)`, 'success');
            log(`Total latency: ${writeLatency + readLatency}ms`);
            statusEl.innerText = "Connected";
            statusEl.className = "text-brand";
        } else {
            throw new Error("Document read back failed: Not found");
        }

    } catch (error) {
        log(`Test failed: ${error.message}`, 'error');
        console.error("Firestore Test Error:", error);
        statusEl.innerText = "Failed";
        statusEl.className = "text-red-500";

        if (error.code === 'permission-denied') {
            log("Root Cause: Firestore Security Rules are blocking access.", 'error');
        } else if (error.message.includes('network')) {
            log("Root Cause: Network error or blocked connection.", 'error');
        }
    }
}

// Export for UI trigger
window.testFirestoreConnection = testDB;
