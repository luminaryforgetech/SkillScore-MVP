// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract SkillScoreLendingPool is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public usdc;
    address public loanManager;

    // Pool State
    uint256 public totalLiquidity;   // Total USDC in the pool (Idle + Lent)
    uint256 public totalLent;        // USDC currently lent out
    uint256 public totalShares;      // Total LP shares minted

    // Lender State
    mapping(address => uint256) public shares; // Lender -> LP Shares

    event Deposit(address indexed lender, uint256 amount, uint256 sharesMinted);
    event Withdraw(address indexed lender, uint256 amount, uint256 sharesBurned);
    event FundsRequested(address indexed borrower, uint256 amount);
    event FundsRepaid(uint256 amount);

    constructor(address _usdc) Ownable(msg.sender) {
        usdc = IERC20(_usdc);
    }

    function setLoanManager(address _loanManager) external onlyOwner {
        loanManager = _loanManager;
    }

    modifier onlyLoanManager() {
        require(msg.sender == loanManager, "Caller is not LoanManager");
        _;
    }

    // --- Lender Functions ---

    /**
     * @notice Deposit USDC into the pool to earn interest
     * @param amount Amount of USDC to deposit
     */
    function deposit(uint256 amount) external nonReentrant {
        require(amount > 0, "Amount must be > 0");

        // Calculate Shares to Mint
        uint256 sharesToMint;
        if (totalShares == 0) {
            sharesToMint = amount;
        } else {
            // New Shares = (Deposit Amount * Total Shares) / (Total Liquidity)
            // Total Liquidity includes active loans (assuming they will be repaid)
            // In a simple model, we track explicit TotalLiquidity = Cash + Lent
            sharesToMint = (amount * totalShares) / totalLiquidity;
        }

        // Transfer USDC from Lender to Pool
        usdc.safeTransferFrom(msg.sender, address(this), amount);

        // Update State
        totalLiquidity += amount;
        totalShares += sharesToMint;
        shares[msg.sender] += sharesToMint;

        emit Deposit(msg.sender, amount, sharesToMint);
    }

    /**
     * @notice Withdraw USDC from the pool
     * @param sharesAmount Number of LP shares to burn
     */
    function withdraw(uint256 sharesAmount) external nonReentrant {
        require(sharesAmount > 0, "Shares must be > 0");
        require(shares[msg.sender] >= sharesAmount, "Insufficient shares");

        // Calculate USDC Value
        // Value = (Shares * Total Liquidity) / Total Shares
        uint256 amountToWithdraw = (sharesAmount * totalLiquidity) / totalShares;

        // Ensure enough liquid cash is available (not lent out)
        uint256 currentCash = usdc.balanceOf(address(this));
        require(currentCash >= amountToWithdraw, "Insufficient liquidity in pool");

        // Update State
        shares[msg.sender] -= sharesAmount;
        totalShares -= sharesAmount;
        totalLiquidity -= amountToWithdraw;

        // Transfer USDC to Lender
        usdc.safeTransfer(msg.sender, amountToWithdraw);

        emit Withdraw(msg.sender, amountToWithdraw, sharesAmount);
    }

    // --- LoanManager Interactions ---

    /**
     * @notice Called by LoanManager to fund a loan
     */
    function fundLoan(address borrower, uint256 amount) external onlyLoanManager nonReentrant {
        require(usdc.balanceOf(address(this)) >= amount, "Insufficient pool liquidity");

        usdc.safeTransfer(borrower, amount);
        totalLent += amount;

        emit FundsRequested(borrower, amount);
        // Note: TotalLiquidity remains same (Cash down, Lent up)
    }

    /**
     * @notice Called by LoanManager (or PaymentProcessor) when loan is repaid
     */
    function receiveRepayment(uint256 principal, uint256 interest) external nonReentrant {
        // We expect USDC to have been transferred to this contract BEFORE calling this
        // OR we pull it here. Let's assume funds were sent to this address.
        // Actually, safer if caller approves and we pull.
        
        uint256 totalAmount = principal + interest;
        usdc.safeTransferFrom(msg.sender, address(this), totalAmount);

        totalLent -= principal;
        totalLiquidity += interest; // Interest increases total pool value (and thus share price)

        emit FundsRepaid(totalAmount);
    }

    // --- Views ---

    function getLenderBalance(address lender) external view returns (uint256) {
        if (totalShares == 0) return 0;
        return (shares[lender] * totalLiquidity) / totalShares;
    }
}
