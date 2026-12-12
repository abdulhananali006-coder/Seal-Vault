const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying RecordRegistry with account:", deployer.address);

  const Factory = await hre.ethers.getContractFactory("RecordRegistry");
  const registry = await Factory.deploy();
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  const network = await hre.ethers.provider.getNetwork();
  console.log(`RecordRegistry deployed to: ${address} (chainId=${network.chainId})`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
