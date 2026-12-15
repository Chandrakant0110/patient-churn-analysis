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
      churn: r.month === "2026-10" ? 1 - r.churn : r.churn,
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
import { readFileSync } from "node:fs";
import Papa from "papaparse";
test("published data splits reproduce scores and metrics", () => {
  const read = (f) =>
    Papa.parse(readFileSync(f + ".csv", "utf8"), {
      header: true,
      skipEmptyLines: true,
    }).data;
  const raw = read("data/raw/synthetic");
  assert.deepEqual(validate(raw), sample());
  assert.deepEqual(
    ["train", "test", "forecast"].flatMap((k) => read("data/splits/" + k)),
    raw,
  );
  const a = analyze(raw);
  const report = JSON.parse(readFileSync("reports/metrics.json"));
  assert(Math.abs(a.auc - report.auc) < 1e-10);
  assert.deepEqual(a.metrics.cutoffs, report.cutoffs);
  assert(a.metrics.brier < a.metrics.baselineBrier);
  assert.equal(a.test, 504);
  for (const [file, rows] of [
    ["scores", a.current],
    ["holdout", a.holdout],
  ]) {
    const saved = read("reports/" + file);
    assert.equal(saved.length, rows.length);
    saved.forEach((r, i) => {
      assert.equal(r.id, rows[i].id);
      assert(Math.abs(Number(r.p) - rows[i].p) < 1e-10);
    });
  }
});
