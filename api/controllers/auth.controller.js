export const login = (req, res) => {
    // Mock login just returns the user info passed in
    const { email, walletAddress } = req.body;
    res.json({
        success: true,
        token: "mock-jwt-token-xyz",
        user: {
            id: walletAddress || "user_123",
            email: email || "user@skillfi.xyz",
            walletAddress: walletAddress
        }
    });
};

export const verifyWallet = (req, res) => {
    res.json({ success: true, verified: true });
};
