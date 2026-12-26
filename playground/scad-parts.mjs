// What the tests of OpenSCAD and PythonSCAD share.
import assert from "node:assert/strict";

export const ide = "document.querySelector('codebude-ide')";
/** How many points of the picture have a colour like this. */
export const points = (p, like) => p.evaluate(async like => {
  const image = new Image();
  image.src = await document.querySelector("codebude-ide").picture();
  await image.decode();
  const c = document.createElement("canvas"), g = c.getContext("2d");
  Object.assign(c, { width: image.width, height: image.height });
  g.drawImage(image, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, fits = { red: (r, g, b) => r > 120 && g < 90 && b < 90, blue: (r, g, b) => b > 120 && r < 90 && g < 110, yellow: (r, g, b) => r > 150 && g > 120 && b < 100, dark: (r, g, b) => r < 90 && g < 90 && b < 90 }[like];
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (fits(d[i], d[i + 1], d[i + 2])) n++;
  return n;
}, like);
export const model = p => p.locator(".openscad canvas").waitFor({ timeout: 30000 });
export const seen = async (p, like, wanted = true) => {
  let n;
  for (let i = 0; i < 60; i++) {
    n = await points(p, like).catch(() => -1);
    if (n >= 0 && n > 200 === wanted) return;
    await p.waitForTimeout(100);
  }
  assert.fail(`${like}: ${n}`);
};
export const problem = (p, title) => p.locator(`#problems button:has-text(${JSON.stringify(title)})`).waitFor({ state: "attached", timeout: 15000 }).catch(async () => assert.fail(`${title}: ${await p.locator("#problems").textContent()}`));
export const set = (p, file, text) => p.evaluate(([file, text]) => document.querySelector("codebude-ide").setFile(file, text), [file, text]);
export const complete = async (p, file, text, label) => {
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.type(text);
  await p.locator(".cm-tooltip-autocomplete li", { hasText: label }).first().waitFor({ timeout: 5000 }).catch(async () => assert.fail(`${label}: ${await p.locator(".cm-tooltip-autocomplete").innerText().catch(() => "nothing")}`));
};
