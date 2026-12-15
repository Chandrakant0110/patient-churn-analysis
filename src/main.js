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
  IndianRupee,
  TriangleAlert,
} from "lucide";
import { analyze, sample, columns } from "./model";
const $ = (q) => document.querySelector(q);
const icon = (name) => '<i data-lucide="' + name + '"></i>';
const titles = [
  "Retention overview",
  "Patient risk scores",
  "Monthly cohorts",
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
const money = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
const date = (m) =>
  new Date(m + "-01T00:00:00").toLocaleString("en", {
    month: "short",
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
  const match = (r) => !$("#dept").value || r.department === $("#dept").value;
  const current = data.current.filter(match);
  const past = data.past.filter(match);
  const groups = Object.entries(Object.groupBy(past, (r) => r.month)).map(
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
      ? "All departments · Logistic regression"
      : "Risk forecast for " +
        date(data.current[0].month) +
        "   ·   " +
        (last
          ? "Latest completed cohort, " + date(last.month)
          : "No completed cohort");
  const high = current.filter((r) => r.band === "High");
  const amount = current.reduce((s, r) => s + r.p * r.value, 0);
  $(".cards").innerHTML = [
    ["Patients scored", current.length, "Current cohort", "users"],
    [
      "Churn rate",
      last ? pct(last.rate) : "—",
      last ? last.lost + " of " + last.n + " patients" : "No history",
      "user-round-minus",
    ],
    ["High risk", high.length, "60% probability or higher", "triangle-alert"],
    [
      "Revenue at risk",
      money(amount),
      "Probability-weighted value",
      "indian-rupee",
    ],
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
            label: "Churn %",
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
              callback: (i) => date(points[i].month).replace(" 20", " ’"),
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
    "<h2>Return within 30 days of due date</h2>" +
    table(
      ["Due month", "Patients", "Returned", "Churned", "Retention"],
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
  <h2>Out-of-time evaluation · ${date(data.past.at(-1).month)}</h2>
  <p>Trained on ${data.train.toLocaleString("en-IN")} earlier records. Evaluated on ${data.test} patients with known outcomes.</p>
  <div class="results">${[
    ["ROC-AUC", data.auc],
    ["Brier score", m.brier],
    ["Baseline Brier", m.baselineBrier],
  ]
    .map(([label, n]) => `<div>${label}<b>${n.toFixed(3)}</b></div>`)
    .join("")}</div>
  <p>ROC-AUC measures how well the model ranks patients. Lower Brier scores indicate smaller probability errors. The baseline assigns the training churn rate of ${pct(m.baseline)} to everyone.</p>
  <h2>Follow-up thresholds</h2>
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
  <p>Each bar shows the change in log odds of churn for a one-standard-deviation increase, holding other inputs fixed. Billing and department are excluded.</p>
  ${data.model.weights
    .slice(1)
    .map(
      (w, i) =>
        `<div class="weight"><span>${["Days since visit", "Missed visits", "Completed visits"][i]}</span><div><i style="width:${Math.min(50, Math.abs(w) * 40)}%;${w < 0 ? "right:50%;background:#0b907b" : "left:50%;background:#e67d61"}"></i></div><b>${w > 0 ? "+" : ""}${w.toFixed(2)}</b></div>`,
    )
    .join("")}
  <p>These associations do not establish causes. Confirm follow-up eligibility before outreach.</p>`;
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
      IndianRupee,
      TriangleAlert,
    },
  });
}
function scores() {
  filtered = data.current.filter(
    (r) =>
      (!$("#dept").value || r.department === $("#dept").value) &&
      ($("#band").selectedIndex === 0 || r.band === $("#band").value) &&
      r.id.toLowerCase().includes($("input").value.toLowerCase()),
  );
  const start = page * 8;
  $("#scores").innerHTML = filtered.length
    ? table(
        [
          "Patient ID",
          "Department",
          "Last visit",
          "Risk score",
          "Level",
          "Suggested follow-up",
        ],
        filtered
          .slice(start, start + 8)
          .map((r) => [
            "<b>" + r.id + "</b>",
            r.department,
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
    '<option value="">All departments</option>' +
    [...new Set([...data.current, ...data.past].map((r) => r.department))]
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
            view === 3 ||
            !$("#dept").value ||
            r.department === $("#dept").value,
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
    "<h2>Metric guide</h2><p>Each cohort contains patients due for follow-up that month. Churn means no return within 30 days of the due date.</p><p>Low risk is below 30%, medium is 30% to under 60%, and high is 60% or above. These are demo thresholds.</p><p>Revenue at risk sums each expected visit value multiplied by its churn probability. Suggestions use missed visits and recency rules.</p>",
  );
$("#upload").onclick = () => {
  modal(
    '<h2>Import patient cohorts</h2><p>Use de-identified data only. One row per patient, up to 2 MB. Reload to restore the demo.</p><a href="/sample.csv" download>Download example CSV</a><p>Use a unique ID, due month (YYYY-MM), department, days since last visit, missed and completed visits over the prior year, and expected visit value in rupees. Enter churn as 1 for no return within 30 days or 0 for return. Leave it blank for the newest month.</p><input type="file" accept=".csv"><p role="alert"></p>',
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
load(sample(), "Synthetic data");
