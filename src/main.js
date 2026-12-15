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
import { analyze, columns } from "./model";
const $ = (q) => document.querySelector(q);
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const titles = [
  "Retention overview",
  "Patient risk scores",
  "Appointment cohorts",
  "Model performance",
];
$("nav").innerHTML = ["Overview", "Patients", "Cohorts", "Model"]
  .map(
    (t, i) =>
      "<button>" +
      icon(["layout-dashboard", "users", "layers", "brain-circuit"][i]) +
      t +
      "</button>",
  )
  .join("");
let view = 0,
  page = 0,
  chart,
  data,
  filtered;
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
      (row) => "<tr>" + row.map((c) => "<td>" + c + "</td>").join("") + "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
function render() {
  $("h1").textContent = titles[view];
  document.querySelectorAll("nav button").forEach((el, i) => {
    el.classList.toggle("active", i === view);
    el.onclick = () => {
      view = i;
      page = 0;
      render();
    };
  });
  $("#overview").hidden = view !== 0;
  $("#list").hidden = view > 1;
  $("#cohort").hidden = view !== 2;
  $("#model").hidden = view !== 3;
  $("#dept").hidden = view === 3;
  const match = (r) => !$("#dept").value || r.group === $("#dept").value;
  const current = data.current.filter(match);
  const past = data.past.filter(match);
  const groups = Object.entries(Object.groupBy(past, (r) => r.date)).map(
    ([month, rows]) => {
      const lost = rows.reduce((a, r) => a + r.churn, 0);
      return { month, n: rows.length, lost, rate: lost / rows.length };
    },
  );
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
    view === 3
      ? "Patient-level split · Logistic regression · Exploratory only"
      : "30-day non-return · " +
        (past.length
          ? date(past[0].date) + " – " + date(past.at(-1).date)
          : "No labeled records") +
        " · Retrospective analysis";
  const high = current.filter((r) => r.band === "High");
  const lost = past.reduce((s, r) => s + r.churn, 0);
  $(".cards").innerHTML = [
    ["Patients scored", current.length, "Masked review set", "users"],
    [
      "Non-return rate",
      past.length ? pct(lost / past.length) : "—",
      lost + " of " + past.length + " labeled patients",
      "user-round-minus",
    ],
    [
      "Higher risk",
      high.length,
      "Above training P90 or tied",
      "triangle-alert",
    ],
    ["Returned", past.length - lost, "Within 30 days", "user-round-check"],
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
  if (view === 0) {
    const points = groups.slice(-Number($("#range").value));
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
            tension: 0.32,
            pointRadius: 3,
            pointBackgroundColor: "white",
            borderWidth: 2.5,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation: false,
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
    const counts = bands.map((b) => current.filter((r) => r.band === b).length);
    const a = (counts[0] / current.length) * 100,
      b = 100 - (counts[2] / current.length) * 100;
    $("#risk").innerHTML = current.length
      ? '<div class="ring" style="background:conic-gradient(#119985 ' +
        a +
        "%,#f4b653 0 " +
        b +
        '%,#ee716b 0)"><div>' +
        current.length +
        "<small>Patients</small></div></div><div>" +
        bands
          .map(
            (band, i) =>
              '<button class="legend"><em class="' +
              band +
              '"></em>' +
              band +
              "<b>" +
              counts[i] +
              "</b><small>" +
              pct(counts[i] / current.length) +
              "</small></button>",
          )
          .join("") +
        "</div>"
      : "No patients to score";
    document.querySelectorAll(".legend").forEach(
      (el, i) =>
        (el.onclick = () => {
          view = 1;
          $("#band").value = bands[i];
          $("input").value = "";
          page = 0;
          render();
        }),
    );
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
  scores();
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
function scores() {
  filtered = data.current.filter(
    (r) =>
      (!$("#dept").value || r.group === $("#dept").value) &&
      ($("#band").selectedIndex === 0 || r.band === $("#band").value) &&
      r.id.toLowerCase().includes($("input").value.toLowerCase()),
  );
  const start = page * 8;
  $("#scores").innerHTML = filtered.length
    ? table(
        [
          "Patient ID",
          "Booking delay",
          "Last visit",
          "Risk score",
          "Level",
          "Suggested follow-up",
        ],
        filtered
          .slice(start, start + 8)
          .map((r) => [
            "<b>" + r.id + "</b>",
            r.lead + " days",
            r.days + " days ago",
            pct(r.p),
            '<span class="' + r.band + '">' + r.band + "</span>",
            r.action,
          ]),
      )
    : "<p>No matching patients</p>";
  $("footer").innerHTML =
    (filtered.length ? start + 1 : 0) +
    "–" +
    Math.min(start + 8, filtered.length) +
    " of " +
    filtered.length +
    "<button " +
    (!page ? "disabled" : "") +
    ">Previous</button><button " +
    (start + 8 >= filtered.length ? "disabled" : "") +
    ">Next</button>";
  document.querySelectorAll("footer button").forEach(
    (btn, i) =>
      (btn.onclick = () => {
        page += i ? 1 : -1;
        scores();
      }),
  );
}
function load(rows, label) {
  data = analyze(rows);
  $("#source").textContent = label;
  $("#dept").innerHTML =
    '<option value="">All booking delays</option>' +
    [...new Set([...data.current, ...data.past].map((r) => r.group))]
      .sort()
      .map((v) => "<option>" + v + "</option>")
      .join("");
  $("#band").selectedIndex = 0;
  $("input").value = "";
  page = view = 0;
  render();
}
$("#dept").onchange = $("#range").onchange = () => {
  page = 0;
  render();
};
$("input").oninput = $("#band").onchange = () => {
  page = 0;
  scores();
};
$("#export").onclick = () => {
  const list =
    view === 1 || view === 0
      ? filtered
      : data.current.filter(
          (r) =>
            view === 3 || !$("#dept").value || r.group === $("#dept").value,
        );
  if (!list.length) return modal("<h2>No scores to export</h2>");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      [
        Papa.unparse(
          list.map(({ p, churn, ...r }) => ({
            ...r,
            probability: p.toFixed(5),
          })),
          { escapeFormulae: true },
        ),
      ],
      { type: "text/csv" },
    ),
  );
  link.download = "risk-scores.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
function modal(html) {
  $("dialog div").innerHTML = html;
  $("dialog").showModal();
}
$("#close").onclick = () => $("dialog").close();
$("#info").onclick = () =>
  modal(
    `<h2>Metric guide</h2><p>Non-return means no attendance recorded from the scheduled date through day 30. A missed appointment followed by a return counts as retained. This cannot establish permanent churn.</p><p>The chart uses labeled patients. Scores use separate patients with outcomes hidden. Medium starts at the training median (${pct(data.metrics.cutoffs[0].threshold)}), high at the 90th percentile (${pct(data.metrics.cutoffs[2].threshold)}). These are relative bands. Suggestions are illustrative rules only.</p><p>Default data adapted from <a href="https://www.kaggle.com/datasets/joniarroba/noshowappointments">Joni Hoppen / Aquarela Analytics</a> · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>.</p>`,
  );
$("#upload").onclick = () => {
  modal(
    '<h2>Import patient cohorts</h2><p>De-identified records only, up to 2 MB. Use one patient per row.</p><a href="/cohort.csv" download>Download prepared CSV</a><p>Provide an ID, appointment date (YYYY-MM-DD), days since last attendance, prior missed and attended days, and booking lead days. Enter 1 for no attendance through day 30 or 0 for return in train and test. Leave outcomes blank for review.</p><input type="file" accept=".csv"><p role="alert"></p>',
  );
  $("dialog input").onchange = async (e) => {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 2e6) throw Error("File exceeds 2 MB");
      const result = Papa.parse(await file.text(), {
        header: true,
        skipEmptyLines: "greedy",
        delimiter: ",",
      });
      if (result.errors.length || result.meta.fields.join() !== columns.join())
        throw Error(
          "Check CSV formatting and column order against the example.",
        );
      load(result.data, "Imported data");
      $("dialog").close();
    } catch (err) {
      $("[role=alert]").textContent = err.message;
    }
  };
};
const sample = await fetch("/cohort.csv").then((r) => r.text());
load(
  Papa.parse(sample, { header: true, skipEmptyLines: true }).data,
  "Vitória · Brazil · 2016",
);
