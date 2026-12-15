import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import Papa from "papaparse";
import { analyze, validate } from "../src/model.js";
import { prepare } from "../scripts/prepare.js";
const read = (f) =>
  Papa.parse(readFileSync(f + ".csv", "utf8"), {
    header: true,
    skipEmptyLines: true,
  }).data;
const rows = read("public/cohort");
const a = analyze(rows);
test("distinct patients and masked review outcomes", () => {
  assert.equal(rows.length, 1841);
  assert.deepEqual(
    ["train", "test", "review"].flatMap((k) => read("data/splits/" + k)),
    rows,
  );
  assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert(a.current.every((r) => r.churn === ""));
  assert.equal(a.current.length, 277);
});
test("holdout labels never enter model or bands", () => {
  const b = analyze(
    rows.map((r) => (r.split === "test" ? { ...r, churn: 1 - r.churn } : r)),
  );
  assert.deepEqual(a.current, b.current);
  assert(Math.abs(a.auc + b.auc - 1) < 1e-8);
});
test("published metrics and scores reproduce", () => {
  const report = JSON.parse(readFileSync("reports/metrics.json"));
  assert(Math.abs(a.auc - report.auc) < 1e-10);
  assert.deepEqual(a.metrics.cutoffs, report.cutoffs);
  assert.equal(a.test, 276);
  for (const [file, list] of [
    ["scores", a.current],
    ["holdout", a.holdout],
  ]) {
    const saved = read("reports/" + file);
    assert.equal(saved.length, list.length);
    saved.forEach((r, i) => {
      assert.equal(r.id, list[i].id);
      assert(Math.abs(Number(r.p) - list[i].p) < 1e-10);
    });
  }
});
test("reject invalid imports", () => {
  assert.throws(() => validate([rows[0], rows[0]]), /duplicate/);
  assert.throws(() => validate([{ ...rows[0], lead: 0 }]), /lead/);
  assert.throws(() => validate([{ ...rows.at(-1), churn: 1 }]), /outcome/);
});
test(
  "raw Kaggle archive reproduces features and labels",
  { skip: !existsSync("../source-data/KaggleV2-May-2016.csv") },
  () => {
    assert.deepEqual(
      validate(
        prepare().map((r) => (r.split === "review" ? { ...r, churn: "" } : r)),
      ),
      validate(rows),
    );
  },
);
