const hre = require("hardhat");
const crypto = require("crypto");

async function generateCommitment() {
  const secret = crypto.randomBytes(32);
  const nullifier = crypto.randomBytes(32);

  const commitment = hre.ethers.utils.keccak256(
    hre.ethers.utils.concat([secret, nullifier])
  );

  return {
    commitment,
    secret: hre.ethers.utils.hexlify(secret),
    nullifier: hre.ethers.utils.hexlify(nullifier)
  };
}

async function submitTransaction(deepVMCore, encryptedData) {
  console.log("\n=== Submitting Encrypted Transaction ===");

  const { commitment, secret, nullifier } = await generateCommitment();
  console.log("Commitment:", commitment);
  console.log("Secret:", secret);
  console.log("Nullifier:", nullifier);

  const tx = await deepVMCore.submitEncryptedTransaction(
    commitment,
    encryptedData
  );

  await tx.wait();
  console.log("Transaction submitted! Hash:", tx.hash);

  return { commitment, secret, nullifier };
}

async function verifyTransaction(deepVMCore, commitment, nullifier) {
  console.log("\n=== Verifying Transaction ===");

  const proof = {
    a: hre.ethers.utils.keccak256(hre.ethers.utils.toUtf8Bytes("proof_a")),
    b: hre.ethers.utils.keccak256(hre.ethers.utils.toUtf8Bytes("proof_b")),
    c: hre.ethers.utils.keccak256(hre.ethers.utils.toUtf8Bytes("proof_c")),
    publicInputs: [
      hre.ethers.utils.keccak256(hre.ethers.utils.toUtf8Bytes("public_input_1"))
    ]
  };

  const tx = await deepVMCore.verifyAndProcess(
    commitment,
    nullifier,
    proof
  );

  await tx.wait();
  console.log("Transaction verified! Hash:", tx.hash);
}

async function depositToPool(privacyPool, amount) {
  console.log("\n=== Depositing to Privacy Pool ===");

  const { commitment } = await generateCommitment();
  console.log("Deposit commitment:", commitment);

  const tx = await privacyPool.deposit(commitment, {
    value: hre.ethers.utils.parseEther(amount)
  });

  await tx.wait();
  console.log("Deposit successful! Hash:", tx.hash);

  return commitment;
}

async function main() {
  const DEEPVM_CORE_ADDRESS = process.env.DEEPVM_CORE_ADDRESS || "";
  const PRIVACY_POOL_ADDRESS = process.env.PRIVACY_POOL_ADDRESS || "";

  if (!DEEPVM_CORE_ADDRESS || !PRIVACY_POOL_ADDRESS) {
    console.error("Please set DEEPVM_CORE_ADDRESS and PRIVACY_POOL_ADDRESS environment variables");
    process.exit(1);
  }

  const [signer] = await hre.ethers.getSigners();
  console.log("Interacting with contracts using account:", signer.address);

  const deepVMCore = await hre.ethers.getContractAt("DeepVMCore", DEEPVM_CORE_ADDRESS);
  const privacyPool = await hre.ethers.getContractAt("PrivacyPool", PRIVACY_POOL_ADDRESS);

  const encryptedData = hre.ethers.utils.hexlify(
    hre.ethers.utils.toUtf8Bytes("Encrypted transaction data with privacy")
  );

  const { commitment, nullifier } = await submitTransaction(deepVMCore, encryptedData);

  await new Promise(resolve => setTimeout(resolve, 2000));

  await verifyTransaction(deepVMCore, commitment, nullifier);

  const stats = await deepVMCore.getStats();
  console.log("\n=== DeepVMCore Stats ===");
  console.log("Total Transactions:", stats.total.toString());
  console.log("Private Transactions:", stats.privateTxs.toString());
  console.log("Pool Size:", stats.poolSize.toString());

  console.log("\n=== Testing Privacy Pool ===");
  await depositToPool(privacyPool, "1.0");

  const poolStats = await privacyPool.getPoolStats();
  console.log("\n=== Privacy Pool Stats ===");
  console.log("Balance:", hre.ethers.utils.formatEther(poolStats.balance), "ETH");
  console.log("Total Deposits:", poolStats.deposits.toString());
  console.log("Total Withdrawals:", poolStats.withdrawals.toString());
  console.log("Tree Size:", poolStats.treeSize.toString());
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
