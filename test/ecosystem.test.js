const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("SkillFi Ecosystem Flow", function () {
    let mockUSDC, skillNFT, lendingPool, loanManager;
    let owner, lender, borrower;

    beforeEach(async function () {
        [owner, lender, borrower] = await ethers.getSigners();

        // 1. Deploy Mock USDC
        const MockUSDC = await ethers.getContractFactory("MockUSDC");
        mockUSDC = await MockUSDC.deploy();
        await mockUSDC.waitForDeployment();

        // 2. Deploy SkillNFT
        const SkillNFT = await ethers.getContractFactory("SkillScoreNFT");
        skillNFT = await SkillNFT.deploy();
        await skillNFT.waitForDeployment();

        // 3. Deploy Lending Pool
        const LendingPool = await ethers.getContractFactory("SkillScoreLendingPool");
        lendingPool = await LendingPool.deploy(await mockUSDC.getAddress());
        await lendingPool.waitForDeployment();

        // 4. Deploy Loan Manager
        const LoanManager = await ethers.getContractFactory("LoanManager");
        loanManager = await LoanManager.deploy(await skillNFT.getAddress(), await mockUSDC.getAddress(), await lendingPool.getAddress());
        await loanManager.waitForDeployment();

        // 5. Connect Pool to Manager
        await lendingPool.setLoanManager(await loanManager.getAddress());
    });

    it("Should allow Lender to Deposit", async function () {
        // Mint USDC to Lender
        await mockUSDC.mint(lender.address, 1000);
        await mockUSDC.connect(lender).approve(await lendingPool.getAddress(), 1000);

        // Lender Deposits
        await lendingPool.connect(lender).deposit(1000);

        // Verify
        expect(await lendingPool.getLenderBalance(lender.address)).to.equal(1000);
    });

    it("Should allow Borrower to Request Loan", async function () {
        // 1. Setup Lender Liquidity
        await mockUSDC.mint(lender.address, 5000);
        await mockUSDC.connect(lender).approve(await lendingPool.getAddress(), 5000);
        await lendingPool.connect(lender).deposit(5000);

        // 2. Setup Borrower NFT
        await skillNFT.mintSkillNFT(borrower.address, "uri", 750); // Score 750
        // Approve LoanManager to lock NFT
        // Note: In real flow, user approves specific ID. Here assume auto or test flow.
        // SkillNFT needs setApproval? Standard 721.
        // Actually LoanManager checks ownerOf, doesn't transfer it, just locks via mapping.
        // Wait, LoanManager requires "Not NFT owner" check, but doesn't transferFrom. It sets "nftLocked".

        // 3. Request Loan
        // 750 Score -> Max 2000 USDC? (Example logic in NFT contract)
        const loanAmount = 1000;

        // Borrower requests
        await loanManager.connect(borrower).requestLoan(0, loanAmount, 6); // TokenID 0

        // Verify Funds Moved
        expect(await mockUSDC.balanceOf(borrower.address)).to.equal(loanAmount);
        expect(await lendingPool.getLenderBalance(lender.address)).to.equal(5000); // Shares unchanged
    });
});
