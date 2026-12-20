import test from "node:test";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
test("dos navegadores y conflicto offline", async (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/ink-");
  const server = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: "14173", DATA_DIR: dir },
  });
  t.after(() => {
    server.kill();
    fs.rmSync(dir, { recursive: true });
  });
  await new Promise((ok, fail) => {
    server.stdout.once("data", ok);
    server.once("exit", () => fail(Error("server")));
  });
  const browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_PATH ||
      "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  });
  t.after(() => browser.close());
  const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]);
  for (const p of [a, b]) {
    p.setDefaultTimeout(9000);
    p.on("pageerror", console.error);
    await p.goto("http://127.0.0.1:14173/");
    await p.waitForFunction(() => document.querySelector("output").textContent);
  }
  const synced = (p) => p.waitForSelector('output:has-text("Sincronizado")');
  await a.fill("#title", "Privada");
  await a.fill("textarea", "**primera**");
  await a.click("#theme");
  await a.click("#theme");
  if (process.env.UI_CAPTURE)
    await a.screenshot({ path: process.env.UI_CAPTURE });
  await a.setViewportSize({ width: 390, height: 790 });
  await a.click("nav button");
  assert(await a.isVisible("textarea"));
  await a.click("#panel");
  await a.setViewportSize({ width: 1280, height: 720 });
  await a.fill("#search", "zzz");
  await a.waitForSelector("nav p");
  await a.fill("#search", "");
  await a.click("#panel");
  assert(await a.isHidden("aside"));
  await a.click("#panel");
  await a.click("#sync");
  await a.click("#create");
  await synced(a);
  const key = await a.inputValue("#code");
  await a.click("#close");
  assert(
    !fs
      .readFileSync(dir + "/" + fs.readdirSync(dir)[0], "utf8")
      .includes("primera"),
  );
  await b.click("#sync");
  await b.fill("#code", key);
  await b.click("#join");
  await b.waitForSelector('nav:has-text("primera")');
  await b.click("#mode");
  await b.waitForSelector("article strong");
  await b.click("#mode");
  await b.fill("textarea", "segunda");
  await a.waitForSelector('nav:has-text("segunda")');
  for (const p of [a, b]) await p.context().setOffline(true);
  await a.fill("textarea", "rama A");
  await b.fill("textarea", "rama B");
  await a.reload();
  await a.waitForSelector('nav:has-text("rama A")');
  for (const p of [a, b]) await p.context().setOffline(false);
  for (const p of [a, b])
    for (const x of ["A", "B"])
      await p.waitForSelector('nav:has-text("rama ' + x + '")');
});
