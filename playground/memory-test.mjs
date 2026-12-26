// node playground/memory-test.mjs: programs started again and again in one page, which must let go of the earlier ones.
import assert from "node:assert/strict";
import { open } from "./ide-parts.mjs";

const tools = await open("scratch");
const game = text => `import org.openpatch.scratch.*;\nvoid main() {\n  Window w = new Window(400, 300);\n  Stage s = new Stage();\n  w.setStage(s);\n  s.add(new Sprite("slime", "slimeGreen"));\n  System.out.println("${text}");\n}\n`;

await tools.all([
  ["a changed program started again and again", async p => {
    await tools.start(p, { "Main.java": game("go0") });
    const page = await p.context().newCDPSession(p);
    await page.send("Performance.enable");
    const start = async n => {
      await p.evaluate(async files => {
        const ide = document.querySelector("codebude-ide");
        ide.open({ files });
        await ide.run();
      }, { "Main.java": game("go" + n) });
      await p.waitForFunction(n => document.querySelector("codebude-ide").state.console.includes("go" + n), n);
      await p.locator("#stage canvas").waitFor();
    };
    // what the browser keeps of the pictures, sounds and fonts of the earlier games
    const kept = async () => {
      await page.send("HeapProfiler.collectGarbage");
      const { metrics } = await page.send("Performance.getMetrics"), { backingStorageSize = 0, usedSize } = await page.send("Runtime.getHeapUsage");
      return { listeners: metrics.find(m => m.name === "JSEventListeners").value, megabytes: (backingStorageSize + usedSize) / 1e6 };
    };
    for (let n = 1; n <= 4; n++) await start(n);
    const before = await kept();
    for (let n = 5; n <= 14; n++) await start(n);
    const after = await kept(), each = (after.megabytes - before.megabytes) / 10;
    assert.ok(after.listeners - before.listeners < 10, `listeners: ${before.listeners}, then ${after.listeners}`);
    assert.ok(each < 6, `${each.toFixed(1)} MB stay for each start`);
  }],
  ["a main class named like one of JavaScript's own", async p => {
    await tools.start(p, { "Map.java": 'void main() {\n  System.out.println("the map");\n}\n' });
    await p.waitForFunction(() => document.querySelector("codebude-ide").state.console.includes("the map"));
  }],
]);
