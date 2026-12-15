import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import Papa from "papaparse";
const url = process.env.URL || "https://patient-churn-analysis.vercel.app/";
const read = (f) =>
  Papa.parse(readFileSync(f, "utf8"), { header: true, skipEmptyLines: true })
    .data;
const m = JSON.parse(readFileSync("reports/metrics.json"));
const groups = Object.entries(
  Object.groupBy(
    read("public/cohort.csv").filter((r) => r.churn !== ""),
    (r) => r.date,
  ),
)
  .sort()
  .map(([date, rows]) => ({
    date,
    n: rows.length,
    lost: rows.filter((r) => r.churn === "1").length,
  }));
const counts = ["Low", "Medium", "High"].map(
  (band) => read("reports/scores.csv").filter((r) => r.band === band).length,
);
const b = await chromium.launch({ channel: "chrome" });
const errors = [];
try {
  await Promise.all(
    [1440, 390, 320, 768, 1024, 660].map(async (width) => {
      const mobile = width < 800;
      const p = await b.newPage({
        viewport: { width, height: 900 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      p.setDefaultTimeout(30000);
      p.on("pageerror", (err) => errors.push(err.message));
      p.on("response", (r) => {
        if (r.status() >= 400) errors.push(r.url());
      });
      await p.goto(url, { waitUntil: "networkidle" });
      await p.evaluate(() => document.fonts.ready);
      const check = async (name) => {
        const overflow = await p.evaluate(() =>
          [
            ...document.querySelectorAll(
              ".scroll,.results,.row,#risk,nav,header",
            ),
          ]
            .filter((e) => e.scrollWidth > e.clientWidth + 1)
            .map((e) => [
              e.className,
              e.id,
              e.tagName,
              e.clientWidth,
              e.scrollWidth,
            ]),
        );
        if (overflow.length) console.log(width, overflow);
        assert(
          await p.evaluate(
            () =>
              document.body.scrollWidth <= innerWidth &&
              [
                ...document.querySelectorAll(
                  ".scroll, .results, .row, #risk, nav,header",
                ),
              ].every((e) => e.scrollWidth <= e.clientWidth + 1),
          ),
          width + " " + name,
        );
        if ([390, 1440].includes(width))
          await p.screenshot({
            path: "/private/tmp/cl-" + width + name + ".png",
            fullPage: true,
          });
      };
      const click = async (selector) =>
        mobile ? p.tap(selector) : p.click(selector);
      const open = async (name) => click('nav button:text("' + name + '")');
      const download = async () => {
        const [d] = await Promise.all([
          p.waitForEvent("download"),
          click("#export"),
        ]);
        return read(await d.path());
      };
      await check("Overview");
      await click("#info");
      await p.waitForSelector("dialog[open]");
      assert.equal(await p.locator("dialog a").count(), 2);
      await click("#close");
      await click("#info");
      await p.keyboard.press("Escape");
      assert.equal(await p.locator("dialog").isVisible(), false);
      for (const value of ["3", "100000"]) {
        await p.selectOption("#range", value);
        const rows = groups.slice(-Number(value));
        const n = rows.reduce((s, r) => s + r.n, 0),
          lost = rows.reduce((s, r) => s + r.lost, 0);
        assert.deepEqual(await p.locator(".cards b").allTextContents(), [
          "277",
          ((100 * lost) / n).toFixed(1) + "%",
          String(counts[2]),
          String(n - lost),
        ]);
        assert.deepEqual(
          await p.locator(".legend b").allTextContents(),
          counts.map(String),
        );
        const labels = await p.locator("canvas").getAttribute("aria-label");
        assert.equal(labels.split("%").length - 1, rows.length);
        for (const r of rows)
          assert(labels.includes(((100 * r.lost) / r.n).toFixed(1) + "%"));
        const canvas = p.locator("canvas");
        const before = await canvas.evaluate((c) => c.toDataURL());
        await canvas.scrollIntoViewIfNeeded();
        const box = await canvas.boundingBox();
        if (mobile) await p.touchscreen.tap(box.x + box.width / 2, box.y + 60);
        else await p.mouse.move(box.x + box.width / 2, box.y + 60);
        await p.waitForTimeout(200);
        assert(
          await canvas.evaluate((c, x) => c.toDataURL() !== x, before),
          "tooltip " + width,
        );
        const csv = await download();
        assert.deepEqual(
          csv.map((r) => [r.date, +r.patients, +r.non_return, +r.returned]),
          rows.map((r) => [r.date, r.n, r.lost, r.n - r.lost]),
        );
        await open("Cohorts");
        assert.equal(await p.locator("#cohort tbody tr").count(), rows.length);
        assert.deepEqual(
          await p.locator("#cohort tbody tr td:last-child").allTextContents(),
          rows
            .reverse()
            .map((r) => (100 * (1 - r.lost / r.n)).toFixed(1) + "%"),
        );
        await check("Cohorts");
        await open("Overview");
      }
      await open("Model");
      await check("Model");
      assert.deepEqual(await p.locator(".results b").allTextContents(), [
        m.auc.toFixed(3),
        m.brier.toFixed(4),
        m.baselineBrier.toFixed(4),
      ]);
      assert.equal(await p.locator(".weight i").count(), 4);
      assert.deepEqual(
        (await download()).map((r) => +r.tp),
        m.cutoffs.map((r) => r.tp),
      );
      await open("Overview");
      await check("Overview");
      console.log(width, "passed");
      await p.close();
    }),
  );
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
