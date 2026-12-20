import assert from "node:assert/strict";
export async function pair(a, b, qr = false) {
  await a.click("#invite");
  await a.waitForSelector("#qr");
  await b.click("#sync");
  const invitation = await a.inputValue("#code");
  if (qr) {
    const buffer = await a.locator("#qr").screenshot();
    await b.setInputFiles("#qrImage", {
      name: "invite.png",
      mimeType: "image/png",
      buffer,
    });
    await b.waitForFunction(
      () => globalThis.document.querySelector("#code").value.length > 0,
    );
    assert.equal(await b.inputValue("#code"), invitation);
  } else await b.fill("#code", invitation);
  await b.click("#join");
  await a.waitForSelector("#approve");
  const fingerprint = (await b.innerText("#verify")).split(": ").pop();
  assert(fingerprint.length >= 16);
  assert((await a.innerText("#verify")).includes(fingerprint));
  await a.click("#approve");
  await a.waitForSelector("#approve", { state: "hidden" });
  await b.waitForSelector("#close", { state: "hidden" });
  await a.click("#close");
}
