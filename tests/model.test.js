import test from "node:test";
import assert from "node:assert/strict";
import { analyze, sample, validate } from "../src/model.js";
const rows = sample().filter((_, i) => i % 20 === 0);
test("unlabeled patients only, sorted by probability", () => {
  const result = analyze(rows);
  assert(result.auc > 0.5 && result.auc <= 1);
  assert.equal(
    result.current.length,
    rows.filter((r) => r.churn === "").length,
  );
  result.current.forEach((r, i) => {
    assert.equal(r.churn, "");
    assert(r.p >= 0 && r.p <= (result.current[i - 1]?.p ?? 1));
  });
});
test("holdout labels and billing never enter training", () => {
  const a = analyze(rows);
  const b = analyze(
    rows.map((r) => ({
      ...r,
      value: 0,
      churn: r.month === "2026-11" ? 1 - r.churn : r.churn,
    })),
  );
  assert.deepEqual(
    a.current.map((r) => r.p),
    b.current.map((r) => r.p),
  );
  assert(Math.abs(a.auc + b.auc - 1) < 1e-8);
});
test("reject bad data and time overlap", () => {
  assert.throws(() => validate([rows[0], rows[0]]), /Duplicate/);
  assert.throws(() => validate([{ ...rows[0], days: -3 }]), /days/);
  assert.throws(
    () =>
      analyze(
        rows.map((r) => (r.churn === "" ? { ...r, month: "2025-01" } : r)),
      ),
    /training/,
  );
});
