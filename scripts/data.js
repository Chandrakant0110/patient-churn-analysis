import { writeFileSync } from "node:fs";
import Papa from "papaparse";
import { sample, analyze } from "../src/model.js";
const rows = sample();
const { train, test, auc, model, metrics, holdout, current, past } =
  analyze(rows);
const csv = (file, records) =>
  writeFileSync(file + ".csv", Papa.unparse(records, { newline: "\n" }) + "\n");
const json = (file, obj) =>
  writeFileSync(file + ".json", JSON.stringify(obj, null, 2) + "\n");
csv("data/raw/synthetic", rows);
csv("data/splits/train", past.slice(0, train));
csv("data/splits/test", past.slice(train));
csv(
  "data/splits/forecast",
  rows.filter((r) => r.churn === ""),
);
csv("reports/holdout", holdout);
csv("reports/scores", current);
csv(
  "public/sample",
  rows.filter((_, i) => i % 20 === 0),
);
json("reports/model", model);
json("reports/metrics", {
  synthetic: true,
  train,
  test,
  forecast: current.length,
  auc,
  ...metrics,
});
