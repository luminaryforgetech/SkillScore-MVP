// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "./LoanManager.sol";

contract PaymentProcessor is Ownable, ReentrancyGuard {
    LoanManager public loanManager;
    IERC20 public stablecoin;
    
    struct Payment {
        uint256 paymentId;
        uint256 loanId;
        address payer;
        uint256 amount;
        uint256 timestamp;
        bool onTime;
    }
    
    mapping(uint256 => Payment) public payments;
    uint256 public paymentIdCounter;
    mapping(uint256 => uint256[]) public loanPaymentHistory;
    
    event PaymentProcessed(uint256 indexed paymentId, uint256 indexed loanId, uint256 amount, bool onTime);
    
    constructor(address _loanManager, address _stablecoin) Ownable(msg.sender) {
        loanManager = LoanManager(_loanManager);
        stablecoin = IERC20(_stablecoin);
    }
    
    function processPayment(uint256 loanId, uint256 amount) public nonReentrant {
        LoanManager.Loan memory loan = loanManager.loans(loanId);
        require(loan.borrower == msg.sender, "Not borrower");
        
        bool onTime = block.timestamp <= loan.nextDueDate;
        
        uint256 paymentId = paymentIdCounter;
        paymentIdCounter++;
        
        payments[paymentId] = Payment({
            paymentId: paymentId,
            loanId: loanId,
            payer: msg.sender,
            amount: amount,
            timestamp: block.timestamp,
            onTime: onTime
        });
        
        loanPaymentHistory[loanId].push(paymentId);
        
        // 1. Pull funds from User to this contract
        require(stablecoin.transferFrom(msg.sender, address(this), amount), "Transfer from User failed");
        
        // 2. Approve LoanManager to pull funds
        stablecoin.approve(address(loanManager), amount);
        
        // 3. Call makePayment (which pulls from this contract)
        loanManager.makePayment(loanId, amount);
        
        emit PaymentProcessed(paymentId, loanId, amount, onTime);
    }
    
    function getPaymentHistory(uint256 loanId) public view returns (uint256[] memory) {
        return loanPaymentHistory[loanId];
    }
}