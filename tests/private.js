import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { pair } from "./pair.js";
const origin = process.env.TIZNAL_TEST_ORIGIN || "https://localhost:18443";
const httpCredentials = {
  username: "tiznal",
  password: readFileSync(0, "utf8").trim(),
};
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
});
try {
  const [a, b] = await Promise.all([
    browser.newPage({ httpCredentials }),
    browser.newPage({ httpCredentials }),
  ]);
  for (const p of [a, b]) {
    p.setDefaultTimeout(25000);
    const response = await p.goto(origin);
    assert(response.ok());
    await p.waitForSelector("output");
  }
  await a.fill("#title", "Test");
  await a.fill("#paper textarea", "**first**");
  await a.waitForSelector('output:has-text("Saved locally")');
  await a.click("#sync");
  await a.click("#create");
  await pair(a, b);
  await b.waitForSelector('nav:has-text("first")');
  await b.fill("#paper textarea", "**return**");
  await a.waitForSelector('nav:has-text("return")');
  await b.context().setOffline(true);
  await b.fill("#paper textarea", "**offline**");
  await b.waitForSelector('output:has-text("Saved locally")');
  execFileSync("sudo", [process.argv[2], "restart", process.argv[3]], {
    stdio: "ignore",
  });
  await b.context().setOffline(false);
  await a.waitForSelector('nav:has-text("offline")');
  for (const p of [a, b])
    assert.equal(await p.locator("nav button").count(), 1);
  await a.click("#sync");
  a.on("dialog", (d) => d.accept());
  await a.locator("#devices button").first().click();
  await a.waitForSelector('#info:has-text("Device removed")');
  await a.click("#close");
  await a.fill("#paper textarea", "**later**");
  await a.waitForSelector('output:has-text("Synced")');
  await b.waitForSelector('output:has-text("Access denied")');
  await b.reload();
  await b.waitForSelector('output:has-text("Access denied")');
  assert.equal(await b.inputValue("#paper textarea"), "**offline**");
  console.log(
    "Private HTTPS pairing, bidirectional edits, offline restart and revocation passed",
  );
} finally {
  await browser.close();
}
