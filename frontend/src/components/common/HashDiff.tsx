/** Render an actual SHA-256 hash with per-character divergence highlighting. */
export default function HashDiff({
  expected,
  actual,
}: {
  expected: string;
  actual: string;
}) {
  const cleanExp = expected.trim().toLowerCase().replace(/^0x/, "");
  const cleanAct = actual.trim().toLowerCase().replace(/^0x/, "");
  const len = Math.max(cleanExp.length, cleanAct.length);
  const chars: { c: string; diff: boolean }[] = [];
  for (let i = 0; i < len; i++) {
    const a = cleanAct[i] ?? "";
    chars.push({ c: a, diff: a !== (cleanExp[i] ?? "") });
  }
  return (
    <code className="mono break-all leading-relaxed">
      {chars.map((x, i) => (
        <span
          key={i}
          className={
            x.diff
              ? "rounded-sm bg-garnet/20 font-semibold text-garnet"
              : "text-graphite"
          }
        >
          {x.c}
        </span>
      ))}
    </code>
  );
}
