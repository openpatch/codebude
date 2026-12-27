// The compiler, off the page's thread.
let compiler, runtime;
const excluded = [];

const read = async url => {
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
  return answer;
};

const tasks = {
  async start({ urls }) {
    const [loader, sdk, text] = await Promise.all([
      import(/* @vite-ignore */ /* webpackIgnore: true */ urls.loader),
      read(urls.sdk).then(a => new Response(a.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()),
      read(urls.runtime).then(a => a.text()),
    ]);
    const loaded = await loader.load(urls.wasm).catch(async e => {
      if (!(e instanceof TypeError)) throw e;
      // browsers insist on the type application/wasm, which some web servers do not know
      const address = URL.createObjectURL(new Blob([await (await read(urls.wasm)).arrayBuffer()], { type: "application/wasm" }));
      return loader.load(address).finally(() => URL.revokeObjectURL(address));
    });
    compiler = loaded.exports.create();
    compiler.addZip(new Int8Array(sdk), true);
    runtime = text;
  },

  /** Adds the Java source of a library. Its packages are not the learner's: the debugger does not stop there. */
  async library({ sources, packages, excluded: extra = [] }) {
    const files = await (await read(sources)).json();
    for (const path in files) compiler.addSource(path, files[path]);
    excluded.push(...packages.map(p => p + "."), ...extra);
  },

  compile({ files, entries }) {
    const start = performance.now();
    for (const path in files) compiler.addSource(path, files[path]);
    try {
      const js = compiler.compile(runtime, "!" + (excluded.join(",") || "-"), false, entries);
      return {
        js, classes: JSON.parse(compiler.classModel() ?? "null"), jdk: js ? compiler.jdkMembers() : [], ms: performance.now() - start,
        messages: compiler.messages().map(m => ({ error: m.error, code: m.code, file: m.file, line: m.line, column: files[m.file]?.includes("\t") ? realColumn(files[m.file].split("\n")[m.line - 1] ?? "", m.column) : m.column, text: m.text.trimEnd() })),
      };
    } finally {
      for (const path in files) compiler.removeSource(path);
    }
  },

  /** `question`: "complete" or "describe". */
  look({ files, file, position, question }) {
    for (const path in files) compiler.addSource(path, files[path]);
    try { return JSON.parse(compiler[question](file, position) ?? "null"); } finally { for (const path in files) compiler.removeSource(path); }
  },
};

/** javac counts a tab as the way to the next multiple of 8. */
function realColumn(line, column) {
  let at = 0;
  for (let shown = 1; at < line.length && shown < column; at++) shown += line[at] === "\t" ? 8 - (shown - 1) % 8 : 1;
  return at + 1;
}

let queue = Promise.resolve();
onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try {
      postMessage({ id: data.id, result: await tasks[data.task](data) });
    } catch (e) {
      postMessage({ id: data.id, failure: String(e?.stack ?? e).slice(0, 2000) });
    }
  });
};
