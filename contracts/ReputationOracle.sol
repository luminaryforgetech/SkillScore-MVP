// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

contract ReputationOracle is AccessControl {
    bytes32 public constant ORACLE_ROLE = keccak256("ORACLE_ROLE");
    
    struct Reputation {
        uint256 totalLoans;
        uint256 completedLoans;
        uint256 defaultedLoans;
        uint256 onTimePayments;
        uint256 latePayments;
        uint256 totalPaid;
        uint256 trustScore; // 0-100
    }
    
    mapping(address => Reputation) public userReputation;
    
    event ReputationUpdated(address indexed user, uint256 trustScore);
    
    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ORACLE_ROLE, msg.sender);
    }
    
    function updateReputation(
        address user,
        uint256 totalLoans,
        uint256 completedLoans,
        uint256 defaultedLoans,
        uint256 onTimePayments,
        uint256 latePayments,
        uint256 totalPaid
    ) public onlyRole(ORACLE_ROLE) {
        uint256 trustScore = calculateTrustScore(
            totalLoans,
            completedLoans,
            defaultedLoans,
            onTimePayments,
            latePayments
        );
        
        userReputation[user] = Reputation({
            totalLoans: totalLoans,
            completedLoans: completedLoans,
            defaultedLoans: defaultedLoans,
            onTimePayments: onTimePayments,
            latePayments: latePayments,
            totalPaid: totalPaid,
            trustScore: trustScore
        });
        
        emit ReputationUpdated(user, trustScore);
    }
    
    function calculateTrustScore(
        uint256 totalLoans,
        uint256 completedLoans,
        uint256 defaultedLoans,
        uint256 onTimePayments,
        uint256 latePayments
    ) public pure returns (uint256) {
        if (totalLoans == 0) return 50;
        
        uint256 completionRate = (completedLoans * 100) / totalLoans;
        uint256 defaultRate = (defaultedLoans * 100) / totalLoans;
        uint256 onTimeRate = (onTimePayments + latePayments) > 0 
            ? (onTimePayments * 100) / (onTimePayments + latePayments) 
            : 50;
        
        uint256 score = (completionRate * 40 / 100) + (onTimeRate * 40 / 100) + ((100 - defaultRate) * 20 / 100);
        return score > 100 ? 100 : score;
    }
}