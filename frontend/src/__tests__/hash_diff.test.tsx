import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HashDiff from "@/components/common/HashDiff";

describe("HashDiff", () => {
  it("highlights only diverging hex characters regardless of 0x prefix or case", () => {
    const expected = "0xABCDEF1234";
    const actual = "abcdef9230";

    const { container } = render(
      <HashDiff expected={expected} actual={actual} />,
    );
    const spans = Array.from(container.querySelectorAll("span"));
    expect(spans).toHaveLength(10);

    const highlighted = spans
      .filter((s) => s.className.includes("text-garnet"))
      .map((s) => s.textContent);

    // Positions 6 ('9' vs '1') and 9 ('0' vs '4') differ
    expect(highlighted).toEqual(["9", "0"]);
  });

  it("marks zero characters when digests match", () => {
    const digest = "a".repeat(64);
    const { container } = render(
      <HashDiff expected={`0x${digest}`} actual={digest.toUpperCase()} />,
    );
    const highlighted = container.querySelectorAll("span.text-garnet");
    expect(highlighted).toHaveLength(0);
  });
});
