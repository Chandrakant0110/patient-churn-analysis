export const columns = [
  "id",
  "month",
  "department",
  "days",
  "missed",
  "visits",
  "value",
  "churn",
];
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
export function sample() {
  let seed = 37;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const int = (n) => Math.floor(rand() * n);
  const rows = [];
  for (let i = 0; i < 19; i++) {
    const month = new Date(
      Date.UTC(2025, 3 + i + Number(i >= 17) + Number(i === 18)),
    )
      .toISOString()
      .slice(0, 7);
    for (let j = 0; j < 300 + i * 12; j++) {
      const days = 5 + int(86),
        missed = Math.floor(rand() ** 2 * 4),
        visits = 1 + int(10);
      const risk = sigmoid(
        -2.9 +
          days * 0.034 +
          missed * 0.8 -
          visits * 0.23 +
          0.34 * Math.sin(i * 1.5),
      );
      rows.push({
        id: "PT-" + (10001 + rows.length),
        month,
        department: [
          "Cardiology",
          "Neurology",
          "Orthopedics",
          "General care",
          "Pediatrics",
        ][int(5)],
        days,
        missed,
        visits,
        value: 500 + int(40) * 100,
        churn: i === 18 ? "" : Number(rand() < risk),
      });
    }
  }
  return rows;
}
export function validate(data) {
  const seen = new Set();
  return data.map((row, i) => {
    const r = {};
    for (const k of columns) {
      const s = String(row[k] ?? "").trim();
      const valid =
        k === "id"
          ? /^[a-zA-Z0-9_-]{1,32}$/.test(s)
          : k === "department"
            ? /^[a-zA-Z][a-zA-Z &-]{0,39}$/.test(s)
            : k === "month"
              ? /^20\d\d-(0[1-9]|1[012])$/.test(s)
              : k === "churn"
                ? /^[01]?$/.test(s)
                : /^\d{1,7}$/.test(s);
      if (!valid) throw Error("Row " + (i + 2) + " has invalid " + k);
      r[k] =
        ["id", "month", "department"].includes(k) || s === "" ? s : Number(s);
    }
    if (seen.has(r.id)) throw Error("Duplicate patient ID on row " + (i + 2));
    seen.add(r.id);
    return r;
  });
}
function standardizer(train) {
  const keys = ["days", "missed", "visits"];
  const stats = keys.map((k) => {
    const mean = train.reduce((s, r) => s + r[k], 0) / train.length;
    const sd = Math.sqrt(
      train.reduce((s, r) => s + (r[k] - mean) ** 2, 0) / train.length,
    );
    return { mean, sd };
  });
  return {
    scaling: keys.map((key, i) => ({ key, ...stats[i] })),
    transform: (r) => [
      1,
      ...keys.map((k, i) =>
        stats[i].sd ? (r[k] - stats[i].mean) / stats[i].sd : 0,
      ),
    ],
  };
}
const predict = (w, x) => sigmoid(w.reduce((s, v, i) => s + v * x[i], 0));
export function analyze(input) {
  const rows = validate(input);
  const past = rows
    .filter((r) => r.churn !== "")
    .sort((a, b) => a.month.localeCompare(b.month));
  const current = rows.filter((r) => r.churn === "");
  const last = past.at(-1)?.month;
  const train = past.filter((r) => r.month < last),
    test = past.filter((r) => r.month === last);
  if (
    !current.length ||
    current.some((r) => r.month <= last || r.month !== current[0].month) ||
    train.length < 30 ||
    [train, test].some((set) => new Set(set.map((r) => r.churn)).size < 2)
  )
    throw Error(
      "Use 30+ training records, a later test month (both sets need both labels), then one unlabeled month.",
    );
  const w = [0, 0, 0, 0];
  const { scaling, transform: features } = standardizer(train);
  const xs = train.map(features);
  for (let epoch = 0; epoch < 120; epoch++) {
    let grad = w.map(() => 0);
    xs.forEach((x, i) => {
      const diff = predict(w, x) - train[i].churn;
      x.forEach((v, j) => (grad[j] += diff * v));
    });
    w.forEach(
      (v, i) => (w[i] -= 0.4 * (grad[i] / train.length + (i ? 0.01 * v : 0))),
    );
  }
  const score = (r) => predict(w, features(r));
  let wins = 0,
    neg = 0;
  const sorted = test
    .map((r) => ({ ...r, p: score(r) }))
    .sort((a, b) => a.p - b.p);
  for (let i = 0; i < sorted.length;) {
    let j = i,
      positive = 0;
    while (j < sorted.length && sorted[j].p === sorted[i].p)
      positive += sorted[j++].churn;
    const negative = j - i - positive;
    wins += positive * (neg + negative / 2);
    neg += negative;
    i = j;
  }
  const evaluate = (threshold) => {
    let tp = 0,
      fp = 0,
      tn = 0,
      fn = 0;
    for (const r of sorted) {
      if (r.p >= threshold) r.churn ? tp++ : fp++;
      else r.churn ? fn++ : tn++;
    }
    return {
      threshold,
      tp,
      fp,
      tn,
      fn,
      precision: tp + fp ? tp / (tp + fp) : null,
      recall: tp / (tp + fn),
    };
  };
  const baseline = train.reduce((sum, r) => sum + r.churn, 0) / train.length;
  const brier = (fn) =>
    sorted.reduce((sum, r) => sum + (fn(r) - r.churn) ** 2, 0) / sorted.length;
  return {
    model: { scaling, weights: w },
    holdout: sorted,
    metrics: {
      brier: brier((r) => r.p),
      baselineBrier: brier(() => baseline),
      baseline,
      cutoffs: [0.3, 0.5, 0.6].map(evaluate),
    },
    past,
    auc: wins / neg / (test.length - neg),
    train: train.length,
    test: test.length,
    current: current
      .map((r) => {
        const p = score(r);
        return {
          ...r,
          p,
          band: p >= 0.6 ? "High" : p >= 0.3 ? "Medium" : "Low",
          action:
            r.missed >= 2
              ? "Review missed visits and offer a new slot."
              : r.days >= 60
                ? "Check whether follow-up is overdue."
                : "Confirm the next visit and reminder preference.",
        };
      })
      .sort((a, b) => b.p - a.p),
  };
}
