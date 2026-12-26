// What the IDE has to know about Python before Python is there.
const isTestFile = path => /(^|\/)(test_[^/]*|[^/]*_test|tests?)\.py$/.test(path);
/** Programs that show a window. */
export const drawsInPython = files => Object.values(files).some(text => /^[ \t]*(?:import|from)[ \t]+(?:[\w., \t]*,[ \t]*)?(turtle|pygame|matplotlib)\b/m.test(text));

/** The tests in these files: functions test_…, and methods test… of classes. */
export function findPythonTests(files) {
  const suites = [];
  for (const [path, text] of Object.entries(files)) {
    if (!isTestFile(path)) continue;
    const module = path.split("/").at(-1).slice(0, -3);
    let own = null, kind = null, deep = -1;
    for (const line of text.split("\n")) {
      const c = /^class\s+([\p{L}\p{N}_]+)\s*(\([^)]*\))?/u.exec(line), f = /^(\s*)(?:async\s+)?def\s+(test[\p{L}\p{N}_]*)\s*\(/u.exec(line);
      if (c) {
        kind = /^Test/.test(c[1]) || /TestCase/.test(c[2] ?? "") ? { file: path, name: c[1], class: c[1], tests: [], names: {} } : null;
        if (kind) suites.push(kind);
        deep = -1;
      } else if (/^[\p{L}_]/u.test(line)) kind = null;
      if (!f) continue;
      if (!f[1]) {
        if (!own) suites.push(own = { file: path, name: module, class: null, tests: [], names: {} });
        own.tests.push(f[2]);
      } else if (kind && (deep < 0 || deep === f[1].length)) {
        deep = f[1].length;
        kind.tests.push(f[2]);
      }
    }
  }
  return suites.filter(s => s.tests.length).map(s => ({ ...s, tests: [...new Set(s.tests)] }));
}
