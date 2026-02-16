// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./SkillScoreNFT.sol";
import "./SkillScoreLendingPool.sol";

contract LoanManager is Ownable, ReentrancyGuard {
    SkillScoreNFT public skillNFT;
    IERC20 public stablecoin; // USDC or USDT
    
    uint256 public loanIdCounter;
    uint256 public constant LATE_PAYMENT_DAYS = 7;
    uint256 public constant LATE_FEE_PERCENTAGE = 5;
    
    enum LoanStatus { Pending, Active, Completed, Defaulted, Overdue }
    
    struct Loan {
        uint256 loanId;
        address borrower;
        uint256 collateralNFTId;
        uint256 amount;
        uint256 duration; // in months
        uint256 interestRate; // percentage
        uint256 monthlyPayment;
        uint256 totalRepayment;
        uint256 paidAmount;
        uint256 startDate;
        uint256 nextDueDate;
        LoanStatus status;
        uint8 missedPayments;
    }
    
    mapping(uint256 => Loan) public loans;
    mapping(address => uint256[]) public userLoans;
    mapping(uint256 => bool) public nftLocked; // NFT tokenId -> locked status
    mapping(address => uint256) public activeLoansCount;
    
    event LoanRequested(uint256 indexed loanId, address indexed borrower, uint256 amount);
    event LoanApproved(uint256 indexed loanId, uint256 amount, uint256 interestRate);
    event PaymentMade(uint256 indexed loanId, uint256 amount, uint256 remainingAmount);
    event LoanCompleted(uint256 indexed loanId, address indexed borrower);
    event LoanDefaulted(uint256 indexed loanId, address indexed borrower);
    
    SkillScoreLendingPool public lendingPool;
    address public paymentProcessor;

    constructor(address _skillNFT, address _stablecoin, address _lendingPool) Ownable(msg.sender) {
        skillNFT = SkillScoreNFT(_skillNFT);
        stablecoin = IERC20(_stablecoin);
        lendingPool = SkillScoreLendingPool(_lendingPool);
    }

    function setPaymentProcessor(address _paymentProcessor) external onlyOwner {
        paymentProcessor = _paymentProcessor;
    }
    
    function requestLoan(
        uint256 collateralNFTId,
        uint256 amount,
        uint256 duration // in months
    ) public nonReentrant returns (uint256) {
        require(skillNFT.ownerOf(collateralNFTId) == msg.sender, "Not NFT owner");
        require(!nftLocked[collateralNFTId], "NFT already locked");
        require(activeLoansCount[msg.sender] < 3, "Too many active loans");
        
        (uint256 maxLoan, uint256 interestRate) = skillNFT.getLoanEligibility(collateralNFTId);
        require(amount <= maxLoan, "Amount exceeds eligibility");
        require(duration > 0 && duration <= 12, "Invalid duration");
        
        uint256 totalRepayment = amount + (amount * interestRate / 100);
        uint256 monthlyPayment = totalRepayment / duration;
        
        uint256 loanId = loanIdCounter;
        loanIdCounter++;
        
        loans[loanId] = Loan({
            loanId: loanId,
            borrower: msg.sender,
            collateralNFTId: collateralNFTId,
            amount: amount,
            duration: duration,
            interestRate: interestRate,
            monthlyPayment: monthlyPayment,
            totalRepayment: totalRepayment,
            paidAmount: 0,
            startDate: 0, // Not started yet
            nextDueDate: 0,
            status: LoanStatus.Pending, // Wait for approval
            missedPayments: 0
        });
        
        userLoans[msg.sender].push(loanId);
        nftLocked[collateralNFTId] = true;
        // activeLoansCount incremented only on approval? No, limit requests too.
        activeLoansCount[msg.sender]++;
        
        // NO AUTO FUNDING
        
        emit LoanRequested(loanId, msg.sender, amount);
        return loanId;
    }

    function approveLoan(uint256 loanId) external nonReentrant {
        Loan storage loan = loans[loanId];
        require(loan.status == LoanStatus.Pending, "Loan not pending");
        
        // Check if caller is a Lender (has shares > 0)
        // This makes it a "Community Approval" system
        require(lendingPool.getLenderBalance(msg.sender) > 0, "Must be a Lender to approve");

        loan.status = LoanStatus.Active;
        loan.startDate = block.timestamp;
        loan.nextDueDate = block.timestamp + 30 days;

        // Execute Funding
        lendingPool.fundLoan(loan.borrower, loan.amount);

        emit LoanApproved(loanId, loan.amount, loan.interestRate);
    }
    
    function getPendingLoans() external view returns (uint256[] memory) {
        uint256 count = 0;
        for (uint256 i = 0; i < loanIdCounter; i++) {
             if (loans[i].status == LoanStatus.Pending) {
                 count++;
             }
        }
        
        uint256[] memory pendingIds = new uint256[](count);
        uint256 index = 0;
        for (uint256 i = 0; i < loanIdCounter; i++) {
             if (loans[i].status == LoanStatus.Pending) {
                 pendingIds[index] = i;
                 index++;
             }
        }
        return pendingIds;
    }

    function makePayment(uint256 loanId, uint256 amount) public nonReentrant {
        Loan storage loan = loans[loanId];
        require(msg.sender == loan.borrower || msg.sender == paymentProcessor, "Not authorized");
        require(loan.status == LoanStatus.Active || loan.status == LoanStatus.Overdue, "Loan not active");
        
        // Receive Payment
        require(stablecoin.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        
        // Forward to Pool (approve first)
        stablecoin.approve(address(lendingPool), amount);
        
        // Determine split (logic simplified: all goes to pool)
        // In real app: split principal vs interest. Here we just return liquidity.
        // We calculate interest portion roughly or just send all as repayment
        uint256 principalPortion = amount; 
        if(loan.paidAmount + amount > loan.amount) {
           // If mostly paid, some is interest
           // Simplified: Just pass to pool. Pool handles accounting.
        }
        lendingPool.receiveRepayment(amount, 0); 

        loan.paidAmount += amount;
        
        if (loan.paidAmount >= loan.totalRepayment) {
            loan.status = LoanStatus.Completed;
            nftLocked[loan.collateralNFTId] = false;
            activeLoansCount[msg.sender]--;
            emit LoanCompleted(loanId, msg.sender);
        } else {
            loan.nextDueDate = block.timestamp + 30 days;
            loan.status = LoanStatus.Active;
            loan.missedPayments = 0;
        }
        
        emit PaymentMade(loanId, amount, loan.totalRepayment - loan.paidAmount);
    }
}