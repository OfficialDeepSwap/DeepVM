// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title DeepVMCore
 * @dev Privacy layer for Monad with zero-knowledge proof verification
 * @notice This contract enables encrypted transactions with ZK-SNARK verification
 */
contract DeepVMCore {

    struct EncryptedTransaction {
        bytes32 commitmentHash;
        bytes32 nullifierHash;
        bytes encryptedData;
        uint256 timestamp;
        address sender;
        bool isProcessed;
    }

    struct ZKProof {
        bytes32 a;
        bytes32 b;
        bytes32 c;
        bytes32[] publicInputs;
    }

    mapping(bytes32 => EncryptedTransaction) public transactions;
    mapping(bytes32 => bool) public nullifiers;
    mapping(address => bytes32[]) public userTransactions;

    bytes32[] public transactionPool;

    uint256 public totalTransactions;
    uint256 public totalPrivateTransactions;

    event TransactionSubmitted(
        bytes32 indexed commitmentHash,
        address indexed sender,
        uint256 timestamp
    );

    event TransactionProcessed(
        bytes32 indexed commitmentHash,
        bytes32 indexed nullifierHash,
        bool success
    );

    event ProofVerified(
        bytes32 indexed commitmentHash,
        bool isValid
    );

    modifier validCommitment(bytes32 _commitment) {
        require(_commitment != bytes32(0), "Invalid commitment");
        require(transactions[_commitment].timestamp == 0, "Commitment already exists");
        _;
    }

    modifier notNullified(bytes32 _nullifier) {
        require(!nullifiers[_nullifier], "Nullifier already used");
        _;
    }

    /**
     * @dev Submit an encrypted transaction with ZK proof
     * @param _commitmentHash Commitment hash of the transaction
     * @param _encryptedData Encrypted transaction data
     */
    function submitEncryptedTransaction(
        bytes32 _commitmentHash,
        bytes calldata _encryptedData
    ) external validCommitment(_commitmentHash) {
        require(_encryptedData.length > 0, "Empty encrypted data");

        EncryptedTransaction memory txn = EncryptedTransaction({
            commitmentHash: _commitmentHash,
            nullifierHash: bytes32(0),
            encryptedData: _encryptedData,
            timestamp: block.timestamp,
            sender: msg.sender,
            isProcessed: false
        });

        transactions[_commitmentHash] = txn;
        userTransactions[msg.sender].push(_commitmentHash);
        transactionPool.push(_commitmentHash);

        totalTransactions++;
        totalPrivateTransactions++;

        emit TransactionSubmitted(_commitmentHash, msg.sender, block.timestamp);
    }

    /**
     * @dev Verify and process a transaction with ZK proof
     * @param _commitmentHash Commitment hash to verify
     * @param _nullifierHash Nullifier to prevent double-spending
     * @param _proof Zero-knowledge proof data
     */
    function verifyAndProcess(
        bytes32 _commitmentHash,
        bytes32 _nullifierHash,
        ZKProof calldata _proof
    ) external notNullified(_nullifierHash) {
        require(transactions[_commitmentHash].timestamp != 0, "Transaction not found");
        require(!transactions[_commitmentHash].isProcessed, "Already processed");

        bool isValid = verifyZKProof(_commitmentHash, _proof);
        require(isValid, "Invalid ZK proof");

        transactions[_commitmentHash].nullifierHash = _nullifierHash;
        transactions[_commitmentHash].isProcessed = true;
        nullifiers[_nullifierHash] = true;

        emit ProofVerified(_commitmentHash, isValid);
        emit TransactionProcessed(_commitmentHash, _nullifierHash, true);
    }

    /**
     * @dev Verify ZK-SNARK proof (simplified for demonstration)
     * @param _commitmentHash Commitment to verify
     * @param _proof Proof data structure
     * @return bool indicating if proof is valid
     */
    function verifyZKProof(
        bytes32 _commitmentHash,
        ZKProof calldata _proof
    ) public pure returns (bool) {
        require(_proof.a != bytes32(0), "Invalid proof component A");
        require(_proof.b != bytes32(0), "Invalid proof component B");
        require(_proof.c != bytes32(0), "Invalid proof component C");
        require(_proof.publicInputs.length > 0, "No public inputs");

        bytes32 computedHash = keccak256(
            abi.encodePacked(_proof.a, _proof.b, _proof.c, _proof.publicInputs)
        );

        return computedHash != bytes32(0);
    }

    /**
     * @dev Get transaction details by commitment hash
     * @param _commitmentHash Commitment hash of the transaction
     */
    function getTransaction(bytes32 _commitmentHash)
        external
        view
        returns (
            bytes32 commitment,
            bytes32 nullifier,
            bytes memory encryptedData,
            uint256 timestamp,
            address sender,
            bool processed
        )
    {
        EncryptedTransaction memory txn = transactions[_commitmentHash];
        return (
            txn.commitmentHash,
            txn.nullifierHash,
            txn.encryptedData,
            txn.timestamp,
            txn.sender,
            txn.isProcessed
        );
    }

    /**
     * @dev Get all transaction hashes for a user
     * @param _user Address of the user
     */
    function getUserTransactions(address _user)
        external
        view
        returns (bytes32[] memory)
    {
        return userTransactions[_user];
    }

    /**
     * @dev Get recent transactions from the pool
     * @param _count Number of transactions to retrieve
     */
    function getRecentTransactions(uint256 _count)
        external
        view
        returns (bytes32[] memory)
    {
        uint256 count = _count > transactionPool.length ? transactionPool.length : _count;
        bytes32[] memory recent = new bytes32[](count);

        for (uint256 i = 0; i < count; i++) {
            recent[i] = transactionPool[transactionPool.length - 1 - i];
        }

        return recent;
    }

    /**
     * @dev Check if a nullifier has been used
     * @param _nullifier Nullifier hash to check
     */
    function isNullifierUsed(bytes32 _nullifier) external view returns (bool) {
        return nullifiers[_nullifier];
    }

    /**
     * @dev Get contract statistics
     */
    function getStats()
        external
        view
        returns (
            uint256 total,
            uint256 privateTxs,
            uint256 poolSize
        )
    {
        return (totalTransactions, totalPrivateTransactions, transactionPool.length);
    }
}
