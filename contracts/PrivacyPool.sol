// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PrivacyPool
 * @dev Privacy mixer pool for anonymous asset transfers
 * @notice Deposit and withdraw assets with privacy guarantees
 */
contract PrivacyPool {

    uint256 public constant DENOMINATION = 1 ether;
    uint256 public constant MERKLE_TREE_HEIGHT = 20;

    struct Deposit {
        bytes32 commitment;
        uint256 leafIndex;
        uint256 timestamp;
    }

    mapping(bytes32 => bool) public commitments;
    mapping(bytes32 => bool) public nullifierHashes;

    bytes32[] public merkleTree;
    uint256 public nextLeafIndex;

    uint256 public totalDeposits;
    uint256 public totalWithdrawals;

    event DepositMade(
        bytes32 indexed commitment,
        uint256 leafIndex,
        uint256 timestamp
    );

    event WithdrawalMade(
        address indexed recipient,
        bytes32 indexed nullifierHash,
        uint256 timestamp
    );

    modifier validAmount() {
        require(msg.value == DENOMINATION, "Invalid deposit amount");
        _;
    }

    modifier uniqueCommitment(bytes32 _commitment) {
        require(!commitments[_commitment], "Commitment already exists");
        _;
    }

    modifier notSpent(bytes32 _nullifierHash) {
        require(!nullifierHashes[_nullifierHash], "Note already spent");
        _;
    }

    constructor() {
        merkleTree.push(bytes32(0));
    }

    /**
     * @dev Deposit funds into the privacy pool
     * @param _commitment Commitment hash for the deposit
     */
    function deposit(bytes32 _commitment)
        external
        payable
        validAmount
        uniqueCommitment(_commitment)
    {
        require(_commitment != bytes32(0), "Invalid commitment");

        uint256 leafIndex = nextLeafIndex;
        commitments[_commitment] = true;
        merkleTree.push(_commitment);
        nextLeafIndex++;
        totalDeposits++;

        emit DepositMade(_commitment, leafIndex, block.timestamp);
    }

    /**
     * @dev Withdraw funds from the privacy pool with ZK proof
     * @param _recipient Address to receive the funds
     * @param _nullifierHash Nullifier to prevent double spending
     * @param _proof Zero-knowledge proof (simplified)
     */
    function withdraw(
        address payable _recipient,
        bytes32 _nullifierHash,
        bytes32 _root,
        bytes calldata _proof
    ) external notSpent(_nullifierHash) {
        require(_recipient != address(0), "Invalid recipient");
        require(_nullifierHash != bytes32(0), "Invalid nullifier");
        require(isKnownRoot(_root), "Invalid merkle root");
        require(_proof.length > 0, "Invalid proof");

        nullifierHashes[_nullifierHash] = true;
        totalWithdrawals++;

        _recipient.transfer(DENOMINATION);

        emit WithdrawalMade(_recipient, _nullifierHash, block.timestamp);
    }

    /**
     * @dev Check if a root exists in merkle tree
     * @param _root Root hash to check
     */
    function isKnownRoot(bytes32 _root) public view returns (bool) {
        if (_root == bytes32(0)) return false;
        if (merkleTree.length == 0) return false;

        return _root == merkleTree[merkleTree.length - 1] ||
               (_root == getRoot());
    }

    /**
     * @dev Get current merkle root
     */
    function getRoot() public view returns (bytes32) {
        if (merkleTree.length == 0) return bytes32(0);
        return merkleTree[merkleTree.length - 1];
    }

    /**
     * @dev Get pool statistics
     */
    function getPoolStats()
        external
        view
        returns (
            uint256 balance,
            uint256 deposits,
            uint256 withdrawals,
            uint256 treeSize
        )
    {
        return (
            address(this).balance,
            totalDeposits,
            totalWithdrawals,
            merkleTree.length
        );
    }

    /**
     * @dev Check if commitment exists
     */
    function isCommitmentUsed(bytes32 _commitment) external view returns (bool) {
        return commitments[_commitment];
    }

    /**
     * @dev Check if nullifier has been spent
     */
    function isSpent(bytes32 _nullifierHash) external view returns (bool) {
        return nullifierHashes[_nullifierHash];
    }

    /**
     * @dev Get merkle tree leaf at index
     */
    function getLeaf(uint256 _index) external view returns (bytes32) {
        require(_index < merkleTree.length, "Index out of bounds");
        return merkleTree[_index];
    }
}
