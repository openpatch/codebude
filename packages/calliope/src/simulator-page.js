// The page around MakeCode's simulator. It runs in the frame in which websites are shown, so that a program reaches nothing of the page around it.
const page = isGerman => `<!doctype html>
<html lang="${isGerman ? "de" : "en"}">
<head>
<meta charset="utf-8">
<title>Calliope mini</title>
<style>
  html, body { height: 100%; margin: 0; overflow: hidden; touch-action: manipulation; background: transparent }
  body { display: grid; place-items: center }
  body > svg { width: 90%; height: 96%; overflow: visible }
</style>
</head>
<body>
<script src="simulator.js"></script>
<script src="start.js"></script>
</body>
</html>
`;
const start = run => `(() => {
  const run = ${JSON.stringify(run).replaceAll("<", "\\u003c")};
  const lines = { text: "" };
  // the simulator tells its page what the program writes to the serial port, and mistakes while it runs
  const post = pxsim.Runtime.postMessage;
  pxsim.Runtime.postMessage = m => {
    post(m);
    if (m?.type === "serial" || m?.type === "bulkserial") {
      lines.text += m.type === "serial" ? m.data ?? "" : m.data.map(d => d.data).join("");
      const all = lines.text.split(/\\r?\\n/);
      lines.text = all.pop().slice(-4000);
      for (const line of all) console.log(line.trimEnd()); // lines are filled up with spaces
    } else if (m?.type === "debugger" && m.subtype === "breakpoint" && m.exceptionMessage) console.error(m.exceptionMessage);
    // the button on the board
    else if (m?.type === "simulator" && m.command === "restart") pxsim.Embed.run(run);
  };
  pxsim.Embed.run(run);
})();
`;
const bytes = text => new TextEncoder().encode(text);
/** The files of the page, as bytes: they are not looked through like what somebody has written. `run`: what the compiler made. */
export const simulatorFiles = (simulator, run, isGerman) => new Map([["index.html", page(isGerman)], ["simulator.js", bytes(simulator)], ["start.js", bytes(start(run))]]);
