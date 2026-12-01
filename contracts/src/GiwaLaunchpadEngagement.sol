// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title GiwaLaunchpadEngagement
/// @notice Fee-gated GM/GN shoutouts for GIWA Sepolia.
contract GiwaLaunchpadEngagement {
    enum Kind {
        GM,
        GN
    }

    struct LeaderboardEntry {
        address player;
        uint256 score;
    }

    address public owner;
    uint256 public fee;
    uint256 public constant MAX_MESSAGE_BYTES = 140;
    uint256 public constant MAX_SCORE = 1_000_000;
    uint256 public constant LEADERBOARD_SIZE = 20;

    mapping(address => uint256) public bestScore;
    LeaderboardEntry[20] public leaderboard;

    event Said(address indexed speaker, Kind kind, string message, uint256 timestamp);
    event ScoreSubmitted(address indexed player, uint256 score, uint256 best, uint256 timestamp);
    event FeeUpdated(uint256 fee);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    error NotOwner();
    error InsufficientFee();
    error InvalidMessage();
    error InvalidScore();
    error ZeroAddress();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(uint256 fee_) {
        owner = msg.sender;
        fee = fee_;
        emit OwnershipTransferred(address(0), msg.sender);
        emit FeeUpdated(fee_);
    }

    function say(Kind kind, string calldata message) external payable {
        if (msg.value < fee) revert InsufficientFee();
        uint256 length = bytes(message).length;
        if (length == 0 || length > MAX_MESSAGE_BYTES) revert InvalidMessage();
        emit Said(msg.sender, kind, message, block.timestamp);
    }

    function submitScore(uint256 score) external payable {
        if (msg.value < fee) revert InsufficientFee();
        if (score == 0 || score > MAX_SCORE) revert InvalidScore();

        uint256 best = bestScore[msg.sender];
        if (score > best) {
            best = score;
            bestScore[msg.sender] = best;
            _upsertLeaderboard(msg.sender, best);
        }

        emit ScoreSubmitted(msg.sender, score, best, block.timestamp);
    }

    function getLeaderboard() external view returns (LeaderboardEntry[20] memory) {
        return leaderboard;
    }

    function setFee(uint256 fee_) external onlyOwner {
        fee = fee_;
        emit FeeUpdated(fee_);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function withdraw(address payable to) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        to.transfer(address(this).balance);
    }

    function _upsertLeaderboard(address player, uint256 score) internal {
        int256 existing = -1;
        for (uint256 i = 0; i < LEADERBOARD_SIZE; i++) {
            if (leaderboard[i].player == player) {
                existing = int256(i);
                break;
            }
        }

        if (existing >= 0) {
            leaderboard[uint256(existing)].score = score;
        } else if (leaderboard[LEADERBOARD_SIZE - 1].score < score || leaderboard[LEADERBOARD_SIZE - 1].player == address(0)) {
            leaderboard[LEADERBOARD_SIZE - 1] = LeaderboardEntry({player: player, score: score});
        } else {
            return;
        }

        for (uint256 i = 1; i < LEADERBOARD_SIZE; i++) {
            LeaderboardEntry memory key = leaderboard[i];
            uint256 j = i;
            while (
                j > 0
                    && (leaderboard[j - 1].score < key.score
                        || (leaderboard[j - 1].player == address(0) && key.player != address(0)))
            ) {
                leaderboard[j] = leaderboard[j - 1];
                unchecked {
                    j--;
                }
            }
            leaderboard[j] = key;
        }
    }
}
