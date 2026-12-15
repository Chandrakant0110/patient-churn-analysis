import { writeFileSync } from "node:fs";
import Papa from "papaparse";
import { prepare } from "./prepare.js";
import { analyze } from "../src/model.js";
const rows = prepare().map((r) =>
  r.split === "review" ? { ...r, churn: "" } : r,
);
const { train, test, auc, model, metrics, holdout, current } = analyze(rows);
const csv = (file, records) =>
  writeFileSync(file + ".csv", Papa.unparse(records, { newline: "\n" }) + "\n");
const json = (file, obj) =>
  writeFileSync(file + ".json", JSON.stringify(obj, null, 2) + "\n");
for (const split of ["train", "test", "review"])
  csv(
    "data/splits/" + split,
    rows.filter((r) => r.split === split),
  );
csv("reports/holdout", holdout);
csv("reports/scores", current);
csv("public/cohort", rows);
json("reports/model", model);
json("reports/metrics", {
  source: "joniarroba/noshowappointments v5",
  train,
  test,
  review: current.length,
  auc,
  ...metrics,
});
