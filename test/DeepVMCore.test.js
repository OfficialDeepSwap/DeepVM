const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DeepVMCore", function () {
  let deepVMCore;
  let owner;
  let user1;
  let user2;

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const DeepVMCore = await ethers.getContractFactory("DeepVMCore");
    deepVMCore = await DeepVMCore.deploy();
    await deepVMCore.deployed();
  });

  describe("Deployment", function () {
    it("Should deploy with correct initial values", async function () {
      const stats = await deepVMCore.getStats();
      expect(stats.total).to.equal(0);
      expect(stats.privateTxs).to.equal(0);
      expect(stats.poolSize).to.equal(0);
    });
  });

  describe("Encrypted Transactions", function () {
    it("Should submit encrypted transaction", async function () {
      const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_commitment"));
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");

      await expect(deepVMCore.connect(user1).submitEncryptedTransaction(commitment, encryptedData))
        .to.emit(deepVMCore, "TransactionSubmitted")
        .withArgs(commitment, user1.address, await getBlockTimestamp());

      const stats = await deepVMCore.getStats();
      expect(stats.total).to.equal(1);
      expect(stats.privateTxs).to.equal(1);
    });

    it("Should reject duplicate commitments", async function () {
      const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_commitment"));
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");

      await deepVMCore.connect(user1).submitEncryptedTransaction(commitment, encryptedData);

      await expect(
        deepVMCore.connect(user2).submitEncryptedTransaction(commitment, encryptedData)
      ).to.be.revertedWith("Commitment already exists");
    });

    it("Should reject empty encrypted data", async function () {
      const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_commitment"));

      await expect(
        deepVMCore.connect(user1).submitEncryptedTransaction(commitment, [])
      ).to.be.revertedWith("Empty encrypted data");
    });

    it("Should reject zero commitment", async function () {
      const commitment = ethers.constants.HashZero;
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");

      await expect(
        deepVMCore.connect(user1).submitEncryptedTransaction(commitment, encryptedData)
      ).to.be.revertedWith("Invalid commitment");
    });
  });

  describe("ZK Proof Verification", function () {
    let commitment;
    let nullifier;

    beforeEach(async function () {
      commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_commitment"));
      nullifier = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_nullifier"));

      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");
      await deepVMCore.connect(user1).submitEncryptedTransaction(commitment, encryptedData);
    });

    it("Should verify and process transaction with valid proof", async function () {
      const proof = {
        a: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_a")),
        b: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_b")),
        c: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_c")),
        publicInputs: [ethers.utils.keccak256(ethers.utils.toUtf8Bytes("public_input"))]
      };

      await expect(deepVMCore.connect(user1).verifyAndProcess(commitment, nullifier, proof))
        .to.emit(deepVMCore, "ProofVerified")
        .withArgs(commitment, true);
    });

    it("Should reject duplicate nullifiers", async function () {
      const proof = {
        a: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_a")),
        b: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_b")),
        c: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_c")),
        publicInputs: [ethers.utils.keccak256(ethers.utils.toUtf8Bytes("public_input"))]
      };

      await deepVMCore.connect(user1).verifyAndProcess(commitment, nullifier, proof);

      const commitment2 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_commitment_2"));
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data_2");
      await deepVMCore.connect(user2).submitEncryptedTransaction(commitment2, encryptedData);

      await expect(
        deepVMCore.connect(user2).verifyAndProcess(commitment2, nullifier, proof)
      ).to.be.revertedWith("Nullifier already used");
    });

    it("Should check nullifier usage correctly", async function () {
      expect(await deepVMCore.isNullifierUsed(nullifier)).to.equal(false);

      const proof = {
        a: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_a")),
        b: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_b")),
        c: ethers.utils.keccak256(ethers.utils.toUtf8Bytes("proof_c")),
        publicInputs: [ethers.utils.keccak256(ethers.utils.toUtf8Bytes("public_input"))]
      };

      await deepVMCore.connect(user1).verifyAndProcess(commitment, nullifier, proof);

      expect(await deepVMCore.isNullifierUsed(nullifier)).to.equal(true);
    });
  });

  describe("Transaction Queries", function () {
    it("Should return user transactions", async function () {
      const commitment1 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("commitment_1"));
      const commitment2 = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("commitment_2"));
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");

      await deepVMCore.connect(user1).submitEncryptedTransaction(commitment1, encryptedData);
      await deepVMCore.connect(user1).submitEncryptedTransaction(commitment2, encryptedData);

      const userTxs = await deepVMCore.getUserTransactions(user1.address);
      expect(userTxs.length).to.equal(2);
      expect(userTxs[0]).to.equal(commitment1);
      expect(userTxs[1]).to.equal(commitment2);
    });

    it("Should return recent transactions", async function () {
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");

      for (let i = 0; i < 5; i++) {
        const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes(`commitment_${i}`));
        await deepVMCore.connect(user1).submitEncryptedTransaction(commitment, encryptedData);
      }

      const recent = await deepVMCore.getRecentTransactions(3);
      expect(recent.length).to.equal(3);
    });

    it("Should get transaction details", async function () {
      const commitment = ethers.utils.keccak256(ethers.utils.toUtf8Bytes("test_commitment"));
      const encryptedData = ethers.utils.toUtf8Bytes("encrypted_data");

      await deepVMCore.connect(user1).submitEncryptedTransaction(commitment, encryptedData);

      const tx = await deepVMCore.getTransaction(commitment);
      expect(tx.commitment).to.equal(commitment);
      expect(tx.sender).to.equal(user1.address);
      expect(tx.processed).to.equal(false);
    });
  });

  async function getBlockTimestamp() {
    const blockNumber = await ethers.provider.getBlockNumber();
    const block = await ethers.provider.getBlock(blockNumber);
    return block.timestamp;
  }
});
