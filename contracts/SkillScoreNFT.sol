// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721Burnable.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

contract SkillScoreNFT is ERC721, ERC721URIStorage, ERC721Burnable, AccessControl {
    
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");
    bytes32 public constant ORACLE_ROLE = keccak256("ORACLE_ROLE");
    
    uint256 private _tokenIdCounter;
    
    struct SkillData {
        string skill;           // coding, english, aptitude, design
        uint8 score;            // 0-100
        uint256 mintedAt;
        uint256 lastUpdated;
        bool isActive;
        string testSessionId;   // Backend reference
    }
    
    mapping(uint256 => SkillData) public skillData;
    mapping(address => uint256[]) public userNFTs;
    mapping(address => mapping(string => uint256)) public userSkillNFT; // user -> skill -> tokenId
    
    event NFTMinted(address indexed user, uint256 indexed tokenId, string skill, uint8 score);
    event ScoreUpdated(uint256 indexed tokenId, uint8 newScore, uint8 oldScore);
    
    constructor() ERC721("SkillScore NFT", "SKILLNFT") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(MINTER_ROLE, msg.sender);
    }
    
    function mintSkillNFT(
        address to,
        string memory skill,
        uint8 score,
        string memory _tokenURI,
        string memory testSessionId
    ) public onlyRole(MINTER_ROLE) returns (uint256) {
        require(score <= 100, "Score must be 0-100");
        require(userSkillNFT[to][skill] == 0, "User already has NFT for this skill");
        
        uint256 tokenId = _tokenIdCounter;
        _tokenIdCounter++;
        
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, _tokenURI);
        
        skillData[tokenId] = SkillData({
            skill: skill,
            score: score,
            mintedAt: block.timestamp,
            lastUpdated: block.timestamp,
            isActive: true,
            testSessionId: testSessionId
        });
        
        userNFTs[to].push(tokenId);
        userSkillNFT[to][skill] = tokenId + 1; // +1 to avoid 0 check conflict
        
        emit NFTMinted(to, tokenId, skill, score);
        
        return tokenId;
    }
    
    function updateScore(uint256 tokenId, uint8 newScore) public onlyRole(ORACLE_ROLE) {
        require(newScore <= 100, "Score must be 0-100");
        
        uint8 oldScore = skillData[tokenId].score;
        skillData[tokenId].score = newScore;
        skillData[tokenId].lastUpdated = block.timestamp;
        
        emit ScoreUpdated(tokenId, newScore, oldScore);
    }
    
    function getSkillData(uint256 tokenId) public view returns (SkillData memory) {
        return skillData[tokenId];
    }
    
    function getUserNFTs(address user) public view returns (uint256[] memory) {
        return userNFTs[user];
    }
    
    function getLoanEligibility(uint256 tokenId) public view returns (
        uint256 maxLoanAmount,
        uint256 interestRate
    ) {
        SkillData memory data = skillData[tokenId];
        
        if (data.score >= 80) {
            return (5000 * 10**18, 5); // $5000, 5% APR
        } else if (data.score >= 60) {
            return (2500 * 10**18, 7); // $2500, 7% APR
        } else {
            return (1000 * 10**18, 10); // $1000, 10% APR
        }
    }
    
    // Required overrides
    function supportsInterface(bytes4 interfaceId)
        public view override(ERC721, ERC721URIStorage, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
    
    function tokenURI(uint256 tokenId)
        public view override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }
}
