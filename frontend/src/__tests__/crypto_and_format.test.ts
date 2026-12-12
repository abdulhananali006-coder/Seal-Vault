import { describe, expect, it } from "vitest";
import {
  cryptoAvailable,
  hashesEqual,
  normalizeHash,
  sha256Text,
} from "@/utils/crypto";
import { cn, formatKb, shortAddress, shortHash } from "@/utils/format";

describe("crypto helpers", () => {
  it("normalizes hashes with lowercase and single 0x prefix", () => {
    expect(normalizeHash("  0XABCDEF1234  ")).toBe("0xabcdef1234");
    expect(normalizeHash("abcdef1234")).toBe("0xabcdef1234");
  });

  it("compares hashes case- and prefix-insensitively", () => {
    const raw =
      "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
    expect(hashesEqual(raw, `0x${raw.toUpperCase()}`)).toBe(true);
    expect(hashesEqual(raw, `0x${"0".repeat(64)}`)).toBe(false);
  });

  it("computes real SHA-256 digests matching known test vectors", async () => {
    if (!cryptoAvailable()) return;
    const digest = await sha256Text("test");
    expect(digest).toBe(
      "0x9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    );

    const changed = await sha256Text("Test");
    expect(changed).not.toBe(digest);
  });
});

describe("format helpers", () => {
  it("truncates long hashes and addresses cleanly", () => {
    const hash = "0x1234567890abcdef1234567890abcdef";
    expect(shortHash(hash, 8, 6)).toBe("0x123456…abcdef");
    expect(shortAddress("0x1234567890abcdef")).toBe("0x1234…cdef");
    expect(shortHash("")).toBe("");
  });

  it("formats kilobytes and combines class names", () => {
    expect(formatKb(512)).toBe("512 KB");
    expect(formatKb(2048)).toBe("2.0 MB");
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });
});
