/**
 * SkillFi Web3 Interaction Layer
 * Handles Wallet Connection, Signing, and Contract Calls via Ethers.js
 */

const Web3Service = {
    provider: null,
    signer: null,
    userAddress: null,

    // Chain ID for Polygon Amoy: 0x13882 (80002)
    // Mumbai is deprecated. Switching to Amoy.
    TARGET_CHAIN_ID: '0x13882',
    TARGET_CHAIN_NAME: 'Polygon Amoy',
    TARGET_RPC: 'https://rpc-amoy.polygon.technology/',

    // Addresses (Loaded from contracts-config.js)
    LENDING_POOL_ADDRESS: window.SkillFiContracts?.LENDING_POOL_ADDRESS,
    CREDENTIAL_CONTRACT_ADDRESS: window.SkillFiContracts?.CREDENTIAL_CONTRACT_ADDRESS,
    LOAN_MANAGER_ADDRESS: window.SkillFiContracts?.LOAN_MANAGER_ADDRESS,
    PAYMENT_PROCESSOR_ADDRESS: window.SkillFiContracts?.PAYMENT_PROCESSOR_ADDRESS,
    REPUTATION_ORACLE_ADDRESS: window.SkillFiContracts?.REPUTATION_ORACLE_ADDRESS,

    async init() {
        if (typeof ethers === 'undefined') {
            console.error("Ethers.js not loaded");
            return;
        }
        if (window.ethereum) {
            this.provider = new ethers.BrowserProvider(window.ethereum);
        } else {
            console.warn("Metamask not detected");
        }
    },

    // Minimal ABIs
    SKILL_NFT_ABI: [
        "function mintSkillNFT(address to, string skill, uint8 score, string _tokenURI, string testSessionId) public returns (uint256)"
    ],

    async checkNetwork() {
        if (!this.provider) return false;
        const network = await this.provider.getNetwork();
        // Ethers v6 returns BigInt for chainId
        const chainId = "0x" + network.chainId.toString(16);
        return chainId === this.TARGET_CHAIN_ID;
    },

    async switchNetwork() {
        if (!this.provider) return;
        try {
            await window.ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: this.TARGET_CHAIN_ID }],
            });
            return true;
        } catch (switchError) {
            // This error code 4902 means the chain has not been added to MetaMask.
            if (switchError.code === 4902) {
                try {
                    await window.ethereum.request({
                        method: 'wallet_addEthereumChain',
                        params: [
                            {
                                chainId: this.TARGET_CHAIN_ID,
                                chainName: this.TARGET_CHAIN_NAME,
                                rpcUrls: [this.TARGET_RPC],
                                nativeCurrency: { name: 'MATIC', symbol: 'MATIC', decimals: 18 },
                                blockExplorerUrls: ['https://amoy.polygonscan.com/']
                            },
                        ],
                    });
                    return true;
                } catch (addError) {
                    console.error(addError);
                }
            }
            console.error(switchError);
        }
        return false;
    },

    async connectWallet() {
        if (!this.provider) await this.init();

        if (!this.provider) {
            if (typeof ethers === 'undefined') {
                alert("System Error: Ethers.js library failed to load. Please refresh.");
                return null;
            }
            alert("Please install Metamask to use Web3 features.");
            return null;
        }

        try {
            const accounts = await this.provider.send("eth_requestAccounts", []);

            // Check Network
            const isCorrectNetwork = await this.checkNetwork();
            if (!isCorrectNetwork) {
                const switched = await this.switchNetwork();
                if (!switched) {
                    alert(`Please switch your wallet to ${this.TARGET_CHAIN_NAME} to continue.`);
                    return null;
                }
            }

            this.signer = await this.provider.getSigner();
            this.userAddress = accounts[0];
            return this.userAddress;
        } catch (error) {
            console.error("Connection failed", error);
            return null;
        }
    },

    /**
     * Mints the Trust Score as an SBT/NFT on chain
     * @param {number} score - The calculated trust score
     * @param {string} sessionId - Verification session ID
     */
    async mintCredential(score, sessionId) {
        if (!this.signer) await this.connectWallet();
        if (!this.signer) return { success: false, error: 'Wallet not connected' };

        try {
            // In a real app, we would:
            // 1. Call Backend to get a cryptographic signature (proof that score is real)
            // 2. Call Smart Contract with (score, signature)

            // Simulating Backend Signature Call
            const backendResponse = await fetch('http://localhost:3000/test/sign-result', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    walletAddress: this.userAddress,
                    score: score,
                    sessionId: sessionId
                })
            }).catch(() => null); // Fallback if backend offline for demo

            console.log(`[Web3] Minting to Contract: ${this.CREDENTIAL_CONTRACT_ADDRESS}`);
            console.log(`[Web3] Calling mintSkillNFT(${this.userAddress}, "General", ${score}, "ipfs://...", "${sessionId}")`);

            let txHash = null;

            try {
                // Attempt Real Contract Call
                const contract = new ethers.Contract(this.CREDENTIAL_CONTRACT_ADDRESS, this.SKILL_NFT_ABI, this.signer);
                // Note: This will revert if wallet is not MINTER_ROLE. 
                // We wrap in try/catch to fallback to simulation for demo users.

                // Using gasLimit to prevent automatic estimation failure
                const tx = await contract.mintSkillNFT(
                    this.userAddress,
                    "General",
                    score,
                    "ipfs://QmMockMetadataHash",
                    sessionId,
                    { gasLimit: 500000 }
                );
                console.log("Transaction Sent:", tx.hash);
                await tx.wait();
                txHash = tx.hash;

            } catch (contractError) {
                console.warn("Contract call failed (Expected if not owner/minter):", contractError);
                console.log("Falling back to dummy Self-Transaction to simulate interaction...");

                // Fallback: Send 0 ETH to self to trigger Metamask Popup
                const tx = await this.signer.sendTransaction({
                    to: this.userAddress,
                    value: 0,
                    data: ethers.toUtf8Bytes(`Mint Credential: ${score}`)
                });
                await tx.wait();
                txHash = tx.hash;
            }

            return {
                success: true,
                txHash: txHash || "0xMockHash",
                blockNumber: 1337
            };

        } catch (error) {
            console.error("Minting Error:", error);
            // If user rejected, return failure
            if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
                return { success: false, error: "User Rejected Transaction" };
            }
            return { success: false, error: error.message };
        }
    },

    /**
     * Interacts with Lending Pool to borrow funds
     */
    async requestOnChainLoan(amount, duration) {
        if (!this.signer) await this.connectWallet();

        try {
            // const contract = new ethers.Contract(this.LENDING_POOL_ADDRESS, ABI, this.signer);
            // const tx = await contract.requestLoan(amount, duration);
            // await tx.wait();

            // Mocking the interaction for now
            await new Promise(r => setTimeout(r, 1500));

            return {
                success: true,
                txHash: "0x" + Array(64).fill(0).map(() => Math.floor(Math.random() * 16).toString(16)).join('')
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    }
};

// Initialize on load
window.addEventListener('load', () => Web3Service.init());
