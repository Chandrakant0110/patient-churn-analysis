export const columns = [
  "id",
  "date",
  "days",
  "missed",
  "visits",
  "lead",
  "churn",
  "split",
];
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
export function validate(data) {
  const seen = new Set();
  return data.map((row, i) => {
    const r = Object.fromEntries(
      columns.map((k) => [k, String(row[k] ?? "").trim()]),
    );
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(r.id) || seen.has(r.id))
      throw Error("Invalid or duplicate ID on row " + (i + 2));
    seen.add(r.id);
    if (
      !/^20\d\d-\d\d-\d\d$/.test(r.date) ||
      !Number.isFinite(Date.parse(r.date)) ||
      new Date(r.date).toISOString().slice(0, 10) !== r.date
    )
      throw Error("Invalid date on row " + (i + 2));
    for (const k of ["days", "missed", "visits", "lead"]) {
      if (!/^\d{1,5}$/.test(r[k]) || (k !== "missed" && !Number(r[k])))
        throw Error("Invalid " + k + " on row " + (i + 2));
      r[k] = Number(r[k]);
    }
    if (
      !["train", "test", "review"].includes(r.split) ||
      !(r.split === "review" ? r.churn === "" : /^[01]$/.test(r.churn))
    )
      throw Error("Check split and outcome on row " + (i + 2));
    if (r.churn !== "") r.churn = Number(r.churn);
    r.group =
      r.lead <= 7 ? "1–7 days" : r.lead <= 14 ? "8–14 days" : "15+ days";
    return r;
  });
}
function standardizer(train) {
  const keys = ["days", "missed", "visits", "lead"];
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
    .filter((r) => r.split !== "review")
    .sort((a, b) => a.date.localeCompare(b.date));
  const train = rows.filter((r) => r.split === "train"),
    test = rows.filter((r) => r.split === "test"),
    current = rows.filter((r) => r.split === "review");
  if (
    !current.length ||
    train.length < 30 ||
    [train, test].some((rs) => new Set(rs.map((r) => r.churn)).size !== 2)
  )
    throw Error(
      "Provide 30+ training rows, a test set with both outcomes and unlabeled review rows.",
    );
  const w = [0, 0, 0, 0, 0];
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
  const trainingScores = train.map(score).sort((a, b) => a - b);
  const quantile = (q) => trainingScores[Math.floor(q * trainingScores.length)];
  const cutoffs = [quantile(0.5), quantile(0.75), quantile(0.9)];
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
      cutoffs: cutoffs.map(evaluate),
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
          band: p >= cutoffs[2] ? "High" : p >= cutoffs[0] ? "Medium" : "Low",
          action:
            r.missed >= 2
              ? "Review missed visits and offer a new slot."
              : r.lead > 14
                ? "Check availability after a long booking delay."
                : "Confirm the next visit and reminder preference.",
        };
      })
      .sort((a, b) => b.p - a.p),
  };
}
