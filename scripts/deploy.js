const hre = require("hardhat");

async function main() {
  console.log("Starting DeepVM deployment to Monad...\n");

  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await deployer.getBalance()).toString(), "\n");

  console.log("Deploying DeepVMCore...");
  const DeepVMCore = await hre.ethers.getContractFactory("DeepVMCore");
  const deepVMCore = await DeepVMCore.deploy();
  await deepVMCore.deployed();
  console.log("DeepVMCore deployed to:", deepVMCore.address);

  console.log("\nDeploying PrivacyPool...");
  const PrivacyPool = await hre.ethers.getContractFactory("PrivacyPool");
  const privacyPool = await PrivacyPool.deploy();
  await privacyPool.deployed();
  console.log("PrivacyPool deployed to:", privacyPool.address);

  console.log("\n=== Deployment Summary ===");
  console.log("DeepVMCore:", deepVMCore.address);
  console.log("PrivacyPool:", privacyPool.address);
  console.log("\nVerify contracts with:");
  console.log(`npx hardhat verify --network monad ${deepVMCore.address}`);
  console.log(`npx hardhat verify --network monad ${privacyPool.address}`);

  const stats = await deepVMCore.getStats();
  console.log("\nDeepVMCore initial stats:");
  console.log("Total Transactions:", stats.total.toString());
  console.log("Private Transactions:", stats.privateTxs.toString());

  const poolStats = await privacyPool.getPoolStats();
  console.log("\nPrivacyPool initial stats:");
  console.log("Balance:", poolStats.balance.toString());
  console.log("Deposits:", poolStats.deposits.toString());
  console.log("Withdrawals:", poolStats.withdrawals.toString());
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
