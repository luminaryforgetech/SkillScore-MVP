const hre = require("hardhat");

async function main() {
    console.log("Deploying SkillFi Ecosystem...");
    const [deployer] = await hre.ethers.getSigners();
    console.log("Deploying contracts with the account:", deployer.address);

    const MOCK_USDC_ADDRESS = "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174";

    const ReputationOracle = await hre.ethers.getContractFactory("ReputationOracle");
    const reputationOracle = await ReputationOracle.deploy();
    await reputationOracle.waitForDeployment();
    const oracleAddress = await reputationOracle.getAddress();
    console.log(`ReputationOracle: ${oracleAddress}`);

    const SkillNFT = await hre.ethers.getContractFactory("SkillScoreNFT");
    const skillNFT = await SkillNFT.deploy();
    await skillNFT.waitForDeployment();
    const nftAddress = await skillNFT.getAddress();
    console.log(`SkillScoreNFT: ${nftAddress}`);

    // Deploy MockUSDC if needed (omitted here to match previous flow safely)

    const LendingPool = await hre.ethers.getContractFactory("SkillScoreLendingPool");
    const lendingPool = await LendingPool.deploy(MOCK_USDC_ADDRESS);
    await lendingPool.waitForDeployment();
    const poolAddress = await lendingPool.getAddress();
    console.log(`Shared LendingPool: ${poolAddress}`);

    const LoanManager = await hre.ethers.getContractFactory("LoanManager");
    const loanManager = await LoanManager.deploy(nftAddress, MOCK_USDC_ADDRESS, poolAddress);
    await loanManager.waitForDeployment();
    const loanManagerAddress = await loanManager.getAddress();
    console.log(`LoanManager: ${loanManagerAddress}`);

    await lendingPool.setLoanManager(loanManagerAddress);
    console.log("-> Pool connected to LoanManager");

    const PaymentProcessor = await hre.ethers.getContractFactory("PaymentProcessor");
    const paymentProcessor = await PaymentProcessor.deploy(loanManagerAddress, MOCK_USDC_ADDRESS);
    await paymentProcessor.waitForDeployment();
    const processorAddress = await paymentProcessor.getAddress();
    console.log(`PaymentProcessor: ${processorAddress}`);

    await loanManager.setPaymentProcessor(processorAddress);
    console.log("-> LoanManager connected to PaymentProcessor");

    const fs = require("fs");
    const configPath = "./website/contracts-config.js";
    const configContent = `window.SkillFiContracts = {
    LENDING_POOL_ADDRESS: '${poolAddress}',
    CREDENTIAL_CONTRACT_ADDRESS: '${nftAddress}',
    LOAN_MANAGER_ADDRESS: '${loanManagerAddress}',
    PAYMENT_PROCESSOR_ADDRESS: '${processorAddress}',
    REPUTATION_ORACLE_ADDRESS: '${oracleAddress}'
};`;

    fs.writeFileSync(configPath, configContent);
    console.log("✅ Frontend config updated automatically!");
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
