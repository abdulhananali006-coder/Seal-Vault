const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("RecordRegistry", function () {
  const SAMPLE_UID = "REC-01JEXAMP1234";
  const HASH_V1 = ethers.sha256(ethers.toUtf8Bytes("Clinical Trial Protocol v2.0"));
  const HASH_V2 = ethers.sha256(ethers.toUtf8Bytes("Clinical Trial Protocol v2.1"));
  const HASH_TAMPERED = ethers.sha256(ethers.toUtf8Bytes("Clinical Trial Protocol TAMPERED"));

  async function deployFixture() {
    const [owner, other] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("RecordRegistry");
    const registry = await Factory.deploy();
    await registry.waitForDeployment();
    return { registry, owner, other };
  }

  it("anchors a record hash and verifies a matching digest", async function () {
    const { registry, owner } = await deployFixture();

    await expect(registry.anchorRecord(SAMPLE_UID, "2.0", HASH_V1))
      .to.emit(registry, "RecordAnchored");

    const [contentHash, revision, attestor, timestamp, active] =
      await registry.getRecord(SAMPLE_UID);
    expect(contentHash).to.equal(HASH_V1);
    expect(revision).to.equal("2.0");
    expect(attestor).to.equal(owner.address);
    expect(timestamp).to.be.gt(0);
    expect(active).to.equal(true);

    const [matches, anchored, anchoredHash] =
      await registry.verifyHash(SAMPLE_UID, HASH_V1);
    expect(anchored).to.equal(true);
    expect(matches).to.equal(true);
    expect(anchoredHash).to.equal(HASH_V1);

    const [tamperedMatches] = await registry.verifyHash(SAMPLE_UID, HASH_TAMPERED);
    expect(tamperedMatches).to.equal(false);
  });

  it("rejects duplicate initial anchoring and empty/zero inputs", async function () {
    const { registry } = await deployFixture();
    await expect(
      registry.anchorRecord("", "1.0", HASH_V1),
    ).to.be.revertedWithCustomError(registry, "EmptyField");
    await expect(
      registry.anchorRecord(SAMPLE_UID, "1.0", ethers.ZeroHash),
    ).to.be.revertedWithCustomError(registry, "InvalidHash");

    await registry.anchorRecord(SAMPLE_UID, "1.0", HASH_V1);
    await expect(
      registry.anchorRecord(SAMPLE_UID, "1.0", HASH_V1),
    ).to.be.revertedWithCustomError(registry, "AlreadyAnchored");
  });

  it("allows only the original attestor to supersede a record", async function () {
    const { registry, other } = await deployFixture();
    await registry.anchorRecord(SAMPLE_UID, "2.0", HASH_V1);

    await expect(
      registry.connect(other).supersedeRecord(SAMPLE_UID, "2.1", HASH_V2),
    ).to.be.revertedWithCustomError(registry, "UnauthorizedAttestor");

    await expect(registry.supersedeRecord(SAMPLE_UID, "2.1", HASH_V2))
      .to.emit(registry, "RecordSuperseded");

    const [matchesV2] = await registry.verifyHash(SAMPLE_UID, HASH_V2);
    const [matchesV1] = await registry.verifyHash(SAMPLE_UID, HASH_V1);
    expect(matchesV2).to.equal(true);
    expect(matchesV1).to.equal(false);
    expect(await registry.getRevisionCount(SAMPLE_UID)).to.equal(2);
  });

  it("returns anchored=false for unanchored records", async function () {
    const { registry } = await deployFixture();
    const [matches, anchored] = await registry.verifyHash("REC-UNKNOWN", HASH_V1);
    expect(anchored).to.equal(false);
    expect(matches).to.equal(false);
  });
});
