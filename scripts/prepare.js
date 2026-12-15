import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import Papa from "papaparse";
const digest = (s) => createHash("sha256").update(s).digest("hex");
const day = (s) => Date.parse(s.slice(0, 10)) / 86400000;
export function prepare() {
  const file = readFileSync("../source-data/KaggleV2-May-2016.csv");
  if (
    digest(file) !==
    "9132d3e7d0246617df9041d3764f20ad6f08e7b0d9f0997fa254fc5e52eda27d"
  )
    throw Error("Expected Kaggle version 5");
  const patients = new Map();
  let end = 0,
    invalid = 0;
  Papa.parse(file.toString(), {
    header: true,
    skipEmptyLines: true,
    step: ({ data: r }) => {
      const d = day(r.AppointmentDay),
        lead = d - day(r.ScheduledDay);
      if (lead < 0) {
        invalid++;
        return;
      }
      end = Math.max(end, d);
      if (!patients.has(r.PatientId)) patients.set(r.PatientId, new Map());
      const days = patients.get(r.PatientId);
      const existing = days.get(d);
      days.set(d, {
        d,
        lead: Math.max(lead, existing?.lead || 0),
        attended: r["No-show"] === "No" || !!existing?.attended,
      });
    },
  });
  const rows = [];
  for (const [id, days] of patients) {
    const events = [...days.values()].sort((a, b) => a.d - b.d);
    const i = events.findIndex(
      (e, j) =>
        e.lead > 0 &&
        e.d + 30 <= end &&
        events.slice(0, j).some((x) => x.attended),
    );
    if (i < 0) continue;
    const event = events[i],
      prev = events.slice(0, i),
      visits = prev.filter((x) => x.attended);
    rows.push({
      key: digest("careloop-v1-" + id),
      date: new Date(event.d * 86400000).toISOString().slice(0, 10),
      days: event.d - visits.at(-1).d,
      missed: i - visits.length,
      visits: visits.length,
      lead: event.lead,
      churn: Number(
        !events.slice(i).some((x) => x.d <= event.d + 30 && x.attended),
      ),
    });
  }
  console.log({ invalid, patients: patients.size, eligible: rows.length });
  return rows
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ key, ...r }, i) => ({
      id: "CL-" + (10001 + i),
      ...r,
      split:
        i < Math.floor(rows.length * 0.7)
          ? "train"
          : i < Math.floor(rows.length * 0.85)
            ? "test"
            : "review",
    }));
}
