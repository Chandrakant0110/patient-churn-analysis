import "@fontsource-variable/inter";
import "./style.css";
import Chart from "chart.js/auto";
import Papa from "papaparse";
import {
  createIcons,
  Activity,
  CircleHelp,
  Upload,
  Download,
  LayoutDashboard,
  Users,
  Layers,
  BrainCircuit,
  UserRoundMinus,
  UserRoundCheck,
  TriangleAlert,
} from "lucide";
const $ = (q) => document.querySelector(q);
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const titles = [
  "Retention overview",
  "Appointment cohorts",
  "Model performance",
];
$("nav").innerHTML = ["Overview", "Cohorts", "Model"]
  .map(
    (t, i) =>
      "<button>" +
      icon(["layout-dashboard", "layers", "brain-circuit"][i]) +
      t +
      "</button>",
  )
  .join("");
let view = 0,
  chart,
  data;
const pct = (x) => (100 * x).toFixed(1) + "%";

const date = (m) =>
  new Date(m + "T00:00:00").toLocaleString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const bands = ["Low", "Medium", "High"];
const table = (heads, rows) =>
  '<div class="scroll"><table><thead><tr>' +
  heads.map((h) => "<th>" + h + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) =>
        "<tr>" +
        row
          .map((c, i) => `<td data-label="${heads[i]}">` + c + "</td>")
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
function render() {
  $("h1").textContent = titles[view];
  document.querySelectorAll("nav button").forEach((el, i) => {
    el.classList.toggle("active", i === view);
    el.setAttribute("aria-pressed", String(i === view));
    el.onclick = () => {
      view = i;

      render();
    };
  });
  $("#overview").hidden = view !== 0;
  $("#range").hidden = view === 2;
  $("#export span").textContent =
    view === 2 ? "Export thresholds" : "Export cohorts";

  $("#cohort").hidden = view !== 1;
  $("#model").hidden = view !== 2;
  const groups = data.groups
      .slice(-Number($("#range").value))
      .map((r) => ({ ...r, rate: r.lost / r.n })),
    counts = data.counts;
  const n = groups.reduce((sum, r) => sum + r.n, 0),
    total = counts.reduce((a, b) => a + b, 0);
  const last = groups.at(-1);
  const previous = groups.at(-2);
  const delta = previous ? (last.rate - previous.rate) * 100 : 0;
  $("#trend").textContent = previous
    ? (delta > 0 ? "+" : "") +
      delta.toFixed(1) +
      " pp vs " +
      date(previous.month)
    : "";
  $("#trend").className = delta > 0 ? "up" : "down";

  $("#dates").textContent =
    view === 2
      ? "Patient-level split · Logistic regression · Exploratory only"
      : "30-day non-return · " +
        (n
          ? date(groups[0].month) + " – " + date(last.month)
          : "No labeled records") +
        " · Retrospective analysis";
  const lost = groups.reduce((sum, r) => sum + r.lost, 0);
  $(".cards").innerHTML = [
    ["Patients scored", total, "All review dates", "users"],
    [
      "Non-return rate",
      n ? pct(lost / n) : "—",
      lost + " of " + n + " on selected dates",
      "user-round-minus",
    ],
    ["Higher risk", counts[2], "All review dates · ≥ P90", "triangle-alert"],
    ["Returned", n - lost, "Selected dates · 30 days", "user-round-check"],
  ]
    .map(
      ([label, value, note, symbol]) =>
        "<article>" +
        icon(symbol) +
        label +
        "<b>" +
        value +
        "</b><small>" +
        note +
        "</small></article>",
    )
    .join("");
  chart?.destroy();
  chart = null;
  if (view === 0) {
    const points = groups;
    $("canvas").setAttribute(
      "aria-label",
      points.map((g) => date(g.month) + " " + pct(g.rate)).join(", "),
    );
    const ctx = $("canvas").getContext("2d");
    const fill = ctx.createLinearGradient(0, 0, 0, 210);
    fill.addColorStop(0, "#0bad9270");
    fill.addColorStop(1, "#0bad9200");
    chart = new Chart(ctx, {
      type: "line",
      data: {
        labels: points.map((g) => date(g.month)),
        datasets: [
          {
            label: "Non-return %",
            data: points.map((g) => +(g.rate * 100).toFixed(1)),
            borderColor: "#008575",
            backgroundColor: fill,
            fill: true,
            tension: 0,
            pointRadius: 3,
            pointBackgroundColor: "white",
            borderWidth: 2.5,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: "index", intersect: false },
        plugins: { legend: { display: false } },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (v) => v + "%" },
            grid: { color: "#eef1f4" },
            border: { display: false },
          },
          x: {
            grid: { display: false },
            ticks: {
              callback: (i) => date(points[i].month).split(",")[0],
              maxRotation: 0,
            },
          },
        },
      },
    });
    const a = (counts[0] / total) * 100,
      b = 100 - (counts[2] / total) * 100;
    $("#risk").innerHTML = total
      ? '<div class="ring" style="background:conic-gradient(#119985 ' +
        a +
        "%,#f4b653 0 " +
        b +
        '%,#ee716b 0)"><div>' +
        total +
        "<small>Patients</small></div></div><div>" +
        bands
          .map(
            (band, i) =>
              '<div class="legend"><em class="' +
              band +
              '"></em>' +
              band +
              "<b>" +
              counts[i] +
              "</b><small>" +
              pct(counts[i] / total) +
              "</small></div>",
          )
          .join("") +
        "</div>"
      : "No patients to score";
  }
  $("#cohort").innerHTML =
    "<h2>Return within 30 days of appointment</h2>" +
    table(
      ["Index date", "Patients", "Returned", "No return", "Retention"],
      groups
        .reverse()
        .map((g) => [
          date(g.month),
          g.n,
          g.n - g.lost,
          g.lost,
          pct(1 - g.rate),
        ]),
    );
  const m = data.metrics;
  $("#model").innerHTML = `
  <h2>Held-out patients · ${data.auc < 0.6 ? "Weak ranking performance" : "Exploratory results"}</h2>
  <p>Trained on ${data.train.toLocaleString("en-IN")} distinct patients. Evaluated on ${data.test} patients with known outcomes.</p>
  <div class="results">${[
    ["ROC-AUC", data.auc],
    ["Brier score", m.brier],
    ["Baseline Brier", m.baselineBrier],
  ]
    .map(
      ([label, n]) =>
        `<div>${label}<b>${n.toFixed(label === "ROC-AUC" ? 3 : 4)}</b></div>`,
    )
    .join("")}</div>
  <p>ROC-AUC measures how well the model ranks patients. Lower Brier scores indicate smaller probability errors. The baseline assigns the training non-return rate of ${pct(m.baseline)} to everyone.</p>
  <h2>Training score thresholds · P50, P75, P90</h2>
  ${table(
    [
      "Cutoff",
      "Flagged",
      "True positives",
      "Missed cases",
      "Precision",
      "Recall",
    ],
    m.cutoffs.map((c) => [
      pct(c.threshold),
      c.tp + c.fp,
      c.tp,
      c.fn,
      c.precision === null ? "—" : pct(c.precision),
      pct(c.recall),
    ]),
  )}
  <h2>What drives the score?</h2>
  <p>Each bar shows the change in log odds of non-return for a one-standard-deviation increase, holding other inputs fixed. </p>
  ${data.model.weights
    .slice(1)
    .map(
      (w, i) =>
        `<div class="weight"><span>${["Days since visit", "Missed visits", "Completed visits", "Booking delay"][i]}</span><div><i style="width:${Math.min(50, (Math.abs(w) * 50) / Math.max(0.001, ...data.model.weights.slice(1).map(Math.abs)))}%;${w < 0 ? "right:50%;background:#0b907b" : "left:50%;background:#e67d61"}"></i></div><b>${w > 0 ? "+" : ""}${w.toFixed(2)}</b></div>`,
    )
    .join("")}
  <p>These associations do not establish causes. Historical analysis only. Do not use for care decisions.</p>`;

  createIcons({
    icons: {
      Activity,
      CircleHelp,
      Upload,
      Download,
      LayoutDashboard,
      Users,
      Layers,
      BrainCircuit,
      UserRoundMinus,
      UserRoundCheck,
      TriangleAlert,
    },
  });
}
function modal(html) {
  $("dialog div").innerHTML = html;
  $("dialog").showModal();
}
$("#close").onclick = () => $("dialog").close();
$("#info").onclick = () =>
  modal(
    `<h2>Metric guide</h2><p>Non-return means no attendance recorded from the scheduled date through day 30. A missed appointment followed by a return counts as retained. This cannot establish permanent churn.</p><p>The chart uses labeled patients. Scores use separate patients with outcomes hidden. Medium starts at the training median (${pct(data.metrics.cutoffs[0].threshold)}), high at the 90th percentile (${pct(data.metrics.cutoffs[2].threshold)}). These are relative bands. The date filter changes labeled cohort results only. Review counts and model evaluation always use their full sets.</p><p>Default data adapted from <a href="https://www.kaggle.com/datasets/joniarroba/noshowappointments">Joni Hoppen / Aquarela Analytics</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.</p>`,
  );

import summary from "./summary.json";
data = summary;
$("#range").onchange = render;
$("#export").onclick = () => {
  const rows =
    view === 2
      ? data.metrics.cutoffs.map((c, i) => ({
          percentile: [50, 75, 90][i],
          ...c,
        }))
      : data.groups
          .slice(-Number($("#range").value))
          .map(({ month, n, lost }) => ({
            date: month,
            patients: n,
            returned: n - lost,
            non_return: lost,
            retention_pct: +(100 * (1 - lost / n)).toFixed(1),
          }));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([Papa.unparse(rows)], { type: "text/csv" }),
  );
  a.download = view === 2 ? "model-thresholds.csv" : "cohort-summary.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
render();
