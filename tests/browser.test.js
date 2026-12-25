import { pair } from "./pair.js";
import test from "node:test";
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import assert from "node:assert/strict";
import alpha from "./fixtures/v0.2.0-alpha.json" with { type: "json" };

const origin = "http://127.0.0.1:14173";
async function launch(t) {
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
  return { browser, dir };
}

test("two browsers preserve conflicting offline edits", async (t) => {
  const { browser, dir } = await launch(t);
  const [a, b] = await Promise.all([browser.newPage(), browser.newPage()]);
  for (const p of [a, b]) {
    p.setDefaultTimeout(9000);
    p.on("pageerror", console.error);
    await p.goto(origin);
    await p.locator("output").filter({ hasText: /\S/ }).waitFor();
  }
  const synced = (p) => p.waitForSelector('output:has-text("Synced")');
  assert.equal(await a.locator("html").getAttribute("lang"), "en");
  assert.equal(await a.locator("#add").innerText(), "New note");
  const checkToolbar = async () => {
    await a.getByRole("button", { name: "Bold", exact: true }).waitFor();
    await a.getByRole("button", { name: "Preview", exact: true }).click();
    await a.getByRole("button", { name: "Edit", exact: true }).click();
  };
  await checkToolbar();
  await a.fill("#title", "Private");
  await a.fill("#paper textarea", "**first**");
  await a.click("#theme");
  await a.click("#theme");
  if (process.env.UI_CAPTURE)
    await a.screenshot({ path: process.env.UI_CAPTURE });
  await a.setViewportSize({ width: 390, height: 790 });
  await a.click("nav button");
  assert(await a.isVisible("#paper textarea"));
  await checkToolbar();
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
  assert(
    !fs
      .readFileSync(dir + "/" + fs.readdirSync(dir)[0], "utf8")
      .includes("first"),
  );
  await pair(a, b, true);
  await b.waitForSelector('nav:has-text("first")');
  await b.click("#mode");
  await b.waitForSelector("article strong");
  await b.click("#mode");
  await b.fill("#paper textarea", "second");
  await a.waitForSelector('nav:has-text("second")');
  for (const p of [a, b]) await p.context().setOffline(true);
  await a.fill("#paper textarea", "branch A");
  await b.fill("#paper textarea", "branch B");
  await a
    .locator("output")
    .filter({ hasText: /Saved locally|Pending/ })
    .waitFor();
  await a.reload();
  assert.equal(await a.title(), "Tiznal");
  assert.equal(
    await a.locator("header img").evaluate((img) => img.naturalWidth > 0),
    true,
  );
  await a.waitForSelector('nav:has-text("branch A")');
  for (const p of [a, b]) await p.context().setOffline(false);
  for (const p of [a, b])
    for (const x of ["A", "B"])
      await p.waitForSelector('nav:has-text("branch ' + x + '")');
  await a.click("#compare");
  await a.click("#cancelMerge");
  assert.equal(await a.locator("nav button").count(), 2);
  await a.click("#compare");
  await a.fill("#draft", "Merged result");
  a.once("dialog", (d) => d.accept());
  await a.click("#resolve");
  await b.waitForSelector('nav:has-text("Merged result")');
  assert.equal(await b.locator("nav button").count(), 1);
});

// Synthetic profile. The encrypted packet was produced by public/sync.js
// at tag v0.2.0-alpha. Keep it fixed across wire format migrations.
test("alpha profile survives a stale write, duplicate delivery and reload", async (t) => {
  const { browser, dir } = await launch(t);
  const file = dir + "/" + alpha.path.split("/").pop();
  fs.writeFileSync(file, JSON.stringify(alpha.snapshot));
  const page = await browser.newPage({
    serviceWorkers: "block",
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [
            { name: "ink", value: JSON.stringify(alpha.profile) },
            { name: "chain", value: alpha.chain },
          ],
        },
      ],
    },
  });
  page.setDefaultTimeout(15000);
  const writes = [];
  page.on("response", (response) => {
    if (response.request().method() === "PUT") writes.push(response.status());
  });
  // Another client republishes the same snapshot between GET and PUT.
  let interveningStatus;
  await page.route("**/sync/*", async (route) => {
    const req = route.request();
    if (req.method() === "PUT" && interveningStatus === undefined) {
      const competing = await page.request.put(req.url(), {
        headers: { "X-Ink": "1", "If-Match": alpha.snapshot.rev },
        data: alpha.snapshot.body,
      });
      interveningStatus = competing.status();
    }
    await route.continue();
  });
  const check = async () => {
    await page.locator("output").filter({ hasText: "Synced" }).waitFor();
    const { origins } = await page.context().storageState();
    const state = Object.fromEntries(
      origins
        .find((x) => x.origin === origin)
        .localStorage.map(({ name, value }) => [name, value]),
    );
    assert.equal(state.chain, alpha.chain);
    assert.deepEqual(JSON.parse(state.ink), alpha.profile);
    const stored = await page.evaluate(async () => {
      const storage = await import("/storage.js");
      return (await storage.openStorage()).initial;
    });
    assert.deepEqual(stored, alpha.merged);
    assert.equal(await page.locator("nav button").count(), 2);
  };
  await page.goto(origin);
  await check();
  assert.equal(interveningStatus, 204);
  assert.deepEqual(writes, [409, 204]);
  await page.reload();
  await check();
  assert.deepEqual(writes, [409, 204]);
});

test("preview, cancel, import a vault offline and sync after reconnect", async (t) => {
  const { browser, dir } = await launch(t);
  const folder = dir + "/Vault";
  fs.mkdirSync(folder + "/Work", { recursive: true });
  fs.mkdirSync(folder + "/.obsidian");
  fs.writeFileSync(folder + "/Work/Guide.md", "**Welcome**");
  fs.writeFileSync(folder + "/.obsidian/hidden.md", "Hidden");
  fs.writeFileSync(folder + "/photo.png", "Ignored");
  const a = await browser.newPage();
  a.setDefaultTimeout(12000);
  await a.goto(origin);
  await a.waitForSelector("output");
  await a.evaluate(() =>
    globalThis.navigator.serviceWorker.ready.then(() => true),
  );
  await a.context().setOffline(true);
  const select = async () => {
    await a.click("#openImport");
    await a.setInputFiles("#folder", folder);
    await a.waitForSelector('#titles:has-text("Work / Guide")');
  };
  await select();
  await a.click("#cancelImport");
  assert.equal(await a.locator("nav button").count(), 0);
  await select();
  await a.click("#accept");
  await a
    .locator("output")
    .filter({ hasText: /Saved locally|Pending/ })
    .waitFor();
  await a.reload();
  await a.waitForSelector('nav:has-text("Work / Guide")');
  assert.equal(await a.inputValue("#paper textarea"), "**Welcome**");
  assert.equal(await a.locator("nav button").count(), 1);
  await a.context().setOffline(false);
  await a.click("#sync");
  await a.click("#create");
  await a.waitForSelector('output:has-text("Synced")');
  const b = await browser.newPage();
  b.setDefaultTimeout(12000);
  await b.goto(origin);
  await pair(a, b);
  await b.waitForSelector('nav:has-text("Work / Guide")');
  assert.equal(await b.inputValue("#paper textarea"), "**Welcome**");
});

test("restore a portable ZIP in a clean browser and reject corruption", async (t) => {
  const { browser, dir } = await launch(t);
  const notes = [
    { title: "../日本語", text: "Café" },
    { title: "../日本語", text: "" },
  ];
  const a = await browser.newPage();
  await a.goto(origin);
  await a.waitForSelector("output");
  for (const note of notes) {
    await a.click("#add");
    await a.fill("#title", note.title);
    await a.fill("#paper textarea", note.text);
  }
  a.on("dialog", (d) => d.accept());
  await a.context().setOffline(true);
  for (const path of ["Work/Trips", "Archive/Trips"]) {
    await a.click("#organize");
    await a.fill("#path", path);
    await a.fill("#tags", "Travel, #ideas");
    if (path.startsWith("Archive")) await a.check("#whole");
    await a.click("#apply");
    await a.waitForSelector("#organizer", { state: "hidden", timeout: 4000 });
  }
  await a.context().setOffline(false);
  const downloading = a.waitForEvent("download");
  await a.click("#backup");
  const file = dir + "/backup.zip";
  await (await downloading).saveAs(file);
  const bytes = fs.readFileSync(file);
  assert(bytes.includes("notes/000001.md"));
  assert(!bytes.includes("localStorage"));
  const b = await browser.newPage();
  b.setDefaultTimeout(9000);
  await b.goto(origin);
  await b.waitForSelector("output");
  b.on("dialog", (d) => d.accept());
  await b.setInputFiles("#restoreFile", file);
  await b.waitForSelector("nav button:nth-child(2)");
  await b.reload();
  await b.waitForSelector("nav button:nth-child(2)");
  assert.equal(await b.locator("nav button").count(), 2);
  await b.click("#sync");
  assert.equal(await b.inputValue("#code"), "");
  await b.click("#close");
  await b.selectOption("#folderFilter", "Archive");
  await b.selectOption("#tagFilter", "ideas");
  assert.equal(await b.locator("nav button").count(), 1);
  await b.selectOption("#folderFilter", "");
  await b.selectOption("#tagFilter", "");
  for (const [i, note] of notes.reverse().entries()) {
    await b.locator("nav button").nth(i).click();
    assert.equal(await b.inputValue("#title"), note.title);
    assert.equal(await b.inputValue("#paper textarea"), note.text);
  }
  bytes[bytes.indexOf("Café")] = 0;
  fs.writeFileSync(file, bytes);
  const warning = b.waitForEvent("dialog");
  await b.setInputFiles("#restoreFile", file);
  assert.match((await warning).message(), /Invalid/);
  assert.equal(await b.locator("nav button").count(), 2);
});

test("trash survives reconnect, restore syncs a copy and purge requires confirmation", async (t) => {
  const { browser } = await launch(t);
  const a = await browser.newPage(),
    b = await browser.newPage();
  for (const p of [a, b]) {
    p.setDefaultTimeout(13000);
    await p.goto(origin);
    await p.waitForSelector("output");
  }
  a.on("dialog", (d) => d.accept());
  await a.fill("#title", "Recover me");
  await a.click("#sync");
  await a.click("#create");
  await a.waitForSelector('output:has-text("Synced")');
  await pair(a, b);
  await b.waitForSelector('nav:has-text("Recover me")');
  await b.context().setOffline(true);
  await a.click("#remove");
  await a.waitForSelector('output:has-text("Synced")');
  await b.context().setOffline(false);
  await b.waitForSelector("nav p");
  await b.waitForSelector('output:has-text("Synced")');
  await b.reload();
  await b.click("#trash");
  await b.click("#items summary");
  await b.click('#items button:has-text("Restore")');
  await a.waitForSelector('nav:has-text("Recover me")');
  await a.click("#trash");
  await a.click("#items summary");
  await a.click('#items button:has-text("Delete permanently")');
  await a.click("#trash");
  assert.equal(await a.locator("#items details").count(), 0);
  assert.equal(await a.locator("nav button").count(), 1);
});

test("restore a previous version after reload and keep the replaced text", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(9000);
  p.on("dialog", (d) => d.accept());
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.fill("#paper textarea", "Earlier");
  await p.fill("#paper textarea", "Later");
  await p.waitForSelector('output:has-text("Saved locally")');
  await p.reload();
  await p.click("#history");
  await p.click("#items summary");
  await p.click('#items button:has-text("Restore")');
  await p.waitForSelector("#recovery", { state: "hidden" });
  assert.equal(await p.inputValue("#paper textarea"), "Earlier");
  await p.click("#history");
  assert.equal(await p.locator("#items pre").first().textContent(), "Later");
});

test("keyboard favorites and pins survive reload, filtering and trash", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(7500);
  p.on("dialog", (d) => d.accept());
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.fill("#title", "Zebra");
  await p.press("#favorite", "Space");
  await p.press("#pinned", "Enter");
  await p.click("#add");
  await p.fill("#title", "Ant");
  await p.waitForSelector('output:has-text("Saved locally")');
  await p.reload();
  await p.click("#sort");
  assert.match(
    await p.locator("nav strong").first().innerText(),
    /Pinned.*Zebra/,
  );
  await p.fill("#search", "Ant");
  assert.equal(await p.locator("nav button").count(), 1);
  await p.fill("#search", "");
  await p.click("#favorites");
  assert.equal(await p.locator("nav button").count(), 1);
  await p.click("nav button");
  await p.click("#remove");
  await p.waitForSelector('output:has-text("Saved locally")');
  assert.equal(await p.locator("nav button").count(), 0);
  await p.click("#trash");
  await p.click("#items summary");
  await p.click('#items button:has-text("Restore")');
  await p.waitForSelector('nav:has-text("Zebra")');
  assert.equal(await p.getAttribute("#pinned", "aria-pressed"), "true");
  assert.equal(await p.getAttribute("#favorite", "aria-pressed"), "true");
});

test("wiki links and backlinks navigate in both directions", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(7500);
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.fill("#title", "Guide");
  await p.click("#add");
  await p.fill("#title", "Home");
  await p.fill("#paper textarea", "[[Guide|Open guide]] and [[Unknown]]");
  await p.click("#mode");
  await p.click("article button");
  assert.equal(await p.inputValue("#title"), "Guide");
  await p.click("#links summary");
  await p.click("#links button");
  assert.equal(await p.inputValue("#title"), "Home");
  assert.match(await p.locator("#links").innerText(), /Missing note/);
});
test("live preview renders tables and code offline with native undo and safe HTML", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(9000);
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.evaluate(() =>
    globalThis.navigator.serviceWorker.ready.then(() => true),
  );
  await p.press("#live", "Space");
  const editor = p.locator("#paper textarea");
  const sample =
    "| A | B |\n|---|---|\n| 1 | 2 |\n\n~~~js\nlet a = 1\n~~~\n\n<img src='x' onerror='alert(1)'><script>bad()</script>\n\n";
  await p.keyboard.insertText(sample);
  await p.waitForSelector("article table td");
  assert.match(await p.locator("article pre code").textContent(), /let a/);
  assert.equal(await p.locator("article img,article script").count(), 0);
  await editor.press("End");
  await editor.press("Enter");
  await p.keyboard.type("Extra");
  await editor.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
  assert(!(await editor.inputValue()).includes("Extra"));
  await p.waitForSelector('output:has-text("Saved locally")');
  await p.context().setOffline(true);
  await p.reload();
  await p.waitForSelector("article table");
  await p.click("#live");
  assert(await p.locator("article").isHidden());
  assert((await editor.inputValue()).includes("~~~js"));
});

test("encrypted profile unlocks offline and exports to an independent clean profile", async (t) => {
  const { browser, dir } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(10000);
  const password = "local sample password";
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.fill("#title", "test note");
  await p.fill("#paper textarea", "hidden draft");
  await p.waitForSelector('output:has-text("Saved locally")');
  await p.click("#vault");
  await p.fill("#vaultPassword", password);
  await p.fill("#vaultConfirm", password);
  await p.click("#vaultSubmit");
  await p.waitForSelector('#vaultTitle:has-text("Unlock Tiznal")');
  await p.fill("#vaultPassword", "incorrect phrase");
  await p.click("#vaultSubmit");
  await p.waitForSelector('#vaultError:has-text("Unable")');
  assert.equal(await p.inputValue("#paper textarea"), "");
  await p.context().setOffline(true);
  await p.fill("#vaultPassword", password);
  await p.click("#vaultSubmit");
  await p.waitForSelector('nav:has-text("hidden draft")');
  await p.fill("#paper textarea", "revised text");
  await p.waitForSelector('output:has-text("Saved locally")');
  await p.click("#vault");
  await p.waitForSelector('#vaultTitle:has-text("Unlock Tiznal")');
  await p.fill("#vaultPassword", password);
  await p.click("#vaultSubmit");
  await p.waitForSelector('nav:has-text("revised text")');
  await p.click("#history");
  assert.match(await p.locator("#items").textContent(), /hidden draft/);
  await p.keyboard.press("Escape");
  p.on("dialog", (d) => d.accept());
  const download = p.waitForEvent("download");
  await p.click("#backup");
  const path = dir + "/recovery.zip";
  await (await download).saveAs(path);
  const clean = await browser.newPage();
  clean.on("dialog", (d) => d.accept());
  await clean.goto(origin);
  await clean.waitForSelector("output");
  await clean.setInputFiles("#restoreFile", path);
  await clean.waitForSelector('nav:has-text("revised text")');
});

test("revocation leaves old copies local while an offline member rejoins after rotation", async (t) => {
  const { browser } = await launch(t);
  const [a, b, c] = await Promise.all([
    browser.newPage(),
    browser.newPage(),
    browser.newPage(),
  ]);
  for (const p of [a, b, c]) {
    p.setDefaultTimeout(16000);
    await p.goto(origin);
    await p.waitForSelector("output");
  }
  await a.fill("#title", "Initial");
  await a.waitForSelector('output:has-text("Saved locally")');
  await a.click("#sync");
  await a.click("#create");
  await pair(a, b);
  await a.click("#sync");
  await pair(a, c);
  await c.waitForSelector('nav:has-text("Initial")');
  await c.context().setOffline(true);
  await c.fill("#paper textarea", "Offline work");
  await c.waitForSelector('output:has-text("Saved locally")');
  await a.click("#sync");
  a.on("dialog", (d) => d.accept());
  await a.locator("#devices button").first().click();
  await a.waitForSelector('#info:has-text("Device removed")');
  await a.click("#close");
  await a.click("#add");
  await a.fill("#title", "Future revision");
  await a.waitForSelector('output:has-text("Synced")');
  await b.waitForSelector('output:has-text("Access denied")');
  assert.equal(await b.locator("nav button").count(), 1);
  assert.equal(await b.inputValue("#title"), "Initial");
  await c.context().setOffline(false);
  await c.waitForSelector('nav:has-text("Future revision")');
  await a.waitForSelector('nav:has-text("Offline work")');
  assert.equal(await a.locator("nav button").count(), 2);
  await a.click("#sync");
  await a.click("#rotate");
  await a.waitForSelector('#info:has-text("Key rotated")');
  await c.reload();
  await c.waitForSelector('output:has-text("Synced")');
  assert.equal(await c.locator("nav button").count(), 2);
});

test("profile encryption preserves managed chain ownership across reload", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  await p.goto(origin);
  await p.click("#sync");
  await p.click("#create");
  await p.waitForSelector("#invite");
  await p.click("#close");
  const password = "test local managed profile";
  await p.click("#vault");
  await p.fill("#vaultPassword", password);
  await p.fill("#vaultConfirm", password);
  await p.click("#vaultSubmit");
  await p.waitForSelector('#vaultTitle:has-text("Unlock Tiznal")');
  assert(
    await p.evaluate(() => globalThis.localStorage.getItem("chain") === null),
  );
  await p.fill("#vaultPassword", password);
  await p.click("#vaultSubmit");
  await p.click("#sync");
  await p.waitForSelector("#invite");
});

test("advanced search works offline and clearing restores all notes", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(9000);
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.fill("#title", "Weekly plan");
  await p.fill("#paper textarea", "ready");
  await p.click("#favorite");
  await p.click("#add");
  await p.fill("#title", "Weekly draft");
  await p.waitForSelector('output:has-text("Saved locally")');
  await p.context().setOffline(true);
  await p.click("#favorites");
  await p.fill("#search", 'title:"weekly plan" -draft');
  assert.equal(await p.locator("nav button").count(), 1);
  assert.match(await p.innerText("#count"), /1 \/ 2/);
  await p.fill("#search", "tag:");
  await p.waitForSelector("#searchError");
  await p.click("#resetSearch");
  assert.equal(await p.locator("nav button").count(), 2);
  assert.equal(await p.inputValue("#title"), "Weekly draft");
  await p.fill("#search", "weekly -draft");
  assert.equal(await p.locator("nav button").count(), 1);
});

test("sync details retain the last confirmation across a failed upload and reset on disconnect", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(14000);
  p.on("dialog", (d) => d.accept());
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.click("#sync");
  await p.click("#create");
  await p.waitForSelector("#invite");
  const previous = await p.innerText("#lastSync");
  assert.match(previous, /Last confirmed sync/);
  await p.click("#close");
  let blocked = true;
  await p.route("**/devices", (route) =>
    blocked &&
    ["pull", "patch", "write"].includes(route.request().postDataJSON().action)
      ? route.fulfill({ status: 503 })
      : route.continue(),
  );
  await p.fill("#paper textarea", "Keep this draft");
  await p.waitForSelector('output:has-text("Retrying")');
  await p.click("#sync");
  assert.equal(await p.innerText("#lastSync"), previous);
  assert.match(await p.innerText("#syncHint"), /awaiting confirmation/);
  blocked = false;
  await p.click("#retrySync");
  await p.waitForSelector('#syncMessage:has-text("Synced")');
  assert.equal(await p.innerText("#syncHint"), "");
  await p.click("#leave");
  await p.waitForSelector("#create");
  assert.equal(
    await p.locator("#lastSync").textContent(),
    "No confirmed sync this session",
  );
  assert.equal(await p.inputValue("#paper textarea"), "Keep this draft");
});

test("camera pairing handles denial, cancellation, local decoding and cancelled invitations", async (t) => {
  const { browser } = await launch(t);
  const a = await browser.newPage(),
    b = await browser.newPage();
  for (const p of [a, b]) {
    p.setDefaultTimeout(12000);
    await p.goto(origin);
    await p.waitForSelector("output");
  }
  await a.click("#sync");
  await a.click("#create");
  await a.click("#invite");
  await a.waitForSelector("#qr");
  const frame = await a.locator("#qr").evaluate((canvas) => canvas.toDataURL());
  await b.evaluate((url) => {
    const w = globalThis;
    w.attempts = 0;
    w.navigator.mediaDevices.getUserMedia = async () => {
      const attempt = ++w.attempts;
      if (attempt === 1) throw Error();
      const canvas = w.document.createElement("canvas");
      const image = await w.createImageBitmap(
        new w.Blob(
          [Uint8Array.from(w.atob(url.split(",")[1]), (c) => c.charCodeAt(0))],
          { type: "image/png" },
        ),
      );
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext("2d").fillRect(0, 0, canvas.width, canvas.height);
      const stream = canvas.captureStream(10);
      w.track = stream.getVideoTracks()[0];
      if (attempt >= 4) canvas.getContext("2d").drawImage(image, 0, 0);
      return stream;
    };
  }, frame);
  await b.click("#sync");
  assert.equal(await b.evaluate(() => globalThis.attempts), 0);
  await b.click("#camera");
  await b.waitForSelector('#error:has-text("Camera unavailable")');
  assert(await b.isEnabled("#scan"));
  for (const button of ["#camera", "#close"]) {
    await b.click("#camera");
    await b.waitForSelector("#cameraPreview");
    await b.click(button);
    await b.waitForFunction(() => globalThis.track.readyState === "ended");
  }
  await b.click("#sync");
  await b.click("#camera");
  await b.waitForFunction(() =>
    globalThis.document.querySelector("#code").value.startsWith("tz1."),
  );
  assert.equal(await b.evaluate(() => globalThis.track.readyState), "ended");
  assert.equal(
    (await b.inputValue("#code")) === (await a.inputValue("#code")),
    true,
  );
  await a.click("#cancelInvite");
  await b.click("#join");
  await b.waitForSelector('#error:has-text("unavailable")');
  assert(await b.isEnabled("#code"));
});

test("command palette filters offline, restores focus and respects modal shortcuts", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(7500);
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.context().setOffline(true);
  const editor = p.locator("#paper textarea");
  await editor.fill("Untouched");
  await editor.press("Control+k");
  await p.waitForSelector("#commandQuery");
  await p.keyboard.type("missing action");
  await p.waitForSelector("#noCommands");
  await p.keyboard.press("Escape");
  assert(await editor.evaluate((el) => el === el.ownerDocument.activeElement));
  await editor.press("Meta+k");
  await p.keyboard.press("ArrowDown");
  await p.keyboard.press("Enter");
  await p.waitForSelector("nav button:nth-child(2)");
  await p.click("#openCommands");
  await p.fill("#commandQuery", "sync");
  await p.keyboard.press("Enter");
  await p.waitForSelector("#create");
  await p.keyboard.press("Control+k");
  assert(!(await p.isVisible("#commands")));
  await p.keyboard.press("Escape");
  await editor.press("Control+Shift+f");
  assert(
    await p
      .locator("#search")
      .evaluate((el) => el === el.ownerDocument.activeElement),
  );
});

test("offline wiki completion supports Escape, keyboard selection and native undo", async (t) => {
  const { browser } = await launch(t);
  const p = await browser.newPage();
  p.setDefaultTimeout(7500);
  await p.goto(origin);
  await p.waitForSelector("output");
  await p.fill("#title", "東京 A");
  await p.click("#add");
  await p.fill("#title", "東京 B");
  await p.click("#add");
  await p.fill("#title", "Index");
  await p.context().setOffline(true);
  const editor = p.locator("#paper textarea");
  await editor.fill("~~~md\n[[東京");
  assert(!(await p.isVisible("#linkSuggestions")));
  await editor.fill("Read [[東京");
  await p.waitForSelector("#linkSuggestions");
  await editor.press("Escape");
  assert(!(await p.isVisible("#linkSuggestions")));
  assert.equal(await editor.inputValue(), "Read [[東京");
  await editor.fill("Read [[東京 ");
  await editor.press("ArrowDown");
  await editor.press("Enter");
  assert.equal(await editor.inputValue(), "Read [[東京 B]]");
  await editor.press(process.platform === "darwin" ? "Meta+z" : "Control+z");
  assert.equal(await editor.inputValue(), "Read [[東京 ");
  await editor.fill("Read [[東京 A");
  await p.locator("#linkSuggestions [role=option]").first().click();
  assert.equal(await editor.inputValue(), "Read [[東京 A]]");
  await p.reload();
  await p.waitForSelector('nav:has-text("東京 A")');
});
