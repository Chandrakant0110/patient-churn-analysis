import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1400, height: 940 } });
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => console.error(e));
  await p.goto("http://127.0.0.1:5173");
  await p.waitForSelector("td");
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "/private/tmp/careloop.png" });
  await p.getByRole("button", { name: "Model", exact: true }).click();
  await p.waitForSelector("#model .weight");
  await p.screenshot({ path: "/private/tmp/model-careloop.png" });
  await p.getByRole("button", { name: "Overview", exact: true }).click();
  await p.click(".legend:last-child");
  assert.equal(await p.inputValue("#band"), "High");
  await p.fill("[type=search]", "no-match");
  await p.waitForSelector("#scores p");
  await p.click("#upload");
  await p.setInputFiles("[type=file]", "public/cohort.csv");
  await p.waitForSelector('#source:text("Imported data")');
  await p.selectOption("#dept", { index: 1 });
  await p.selectOption("#range", "3");
  await Promise.all([p.waitForEvent("download"), p.click("#export")]);
  await p.setViewportSize({ width: 390, height: 844 });
  for (const name of ["Overview", "Patients", "Cohorts", "Model"]) {
    await p.getByRole("button", { name, exact: true }).click();
    assert(
      await p.evaluate(() => document.body.scrollWidth <= innerWidth),
      name,
    );
  }
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
