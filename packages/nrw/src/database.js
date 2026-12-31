// Java waits for a ticket by yielding its thread. The UI can keep running
// while SQLite is busy, and Stop can terminate even an unbounded query.
const prefix = "nrw.DatabaseConnector.";

export function createDatabase(session, source) {
  const files = session.host.files, results = new Map(), pending = new Set();
  let next = 1, worker, loading, timer, ended = false;

  function stop(message) {
    clearTimeout(timer);
    worker?.terminate();
    worker = loading = null;
    for (const id of pending) results.set(id, { error: message });
    pending.clear();
  }

  function timeout() {
    clearTimeout(timer);
    if (pending.size) timer = setTimeout(() => stop("SQLite timed out"), worker ? 10000 : 40000);
  }

  async function start() {
    const code = await source();
    if (ended) return;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try {
      // Classic workers can also load this blob from a file:// HTML export.
      worker = new Worker(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    worker.onerror = e => stop(e.message || "SQLite could not start");
    worker.onmessage = ({ data }) => {
      if (!pending.delete(data.id)) return;
      if (data.bytes) files.set(data.path, new Int8Array(data.bytes));
      results.set(data.id, data.result);
      timeout();
    };
    return worker;
  }

  function request(command) {
    const id = next++;
    pending.add(id);
    if (pending.size === 1) timeout();
    const ready = loading ??= start();
    ready.then(w => {
      if (w && ready === loading) w.postMessage({ ...command, id });
    }).catch(e => {
      if (ready === loading) stop(e.message);
    });
    return id;
  }

  return {
    natives: {
      [prefix + "open"](name) {
        const path = name?.replace(/^(?:\.\/)+/, "");
        if (path == null || path.includes("\0") || path.split("/").includes("..") || path.startsWith("/")) {
          const id = next++;
          results.set(id, { error: "Expected a project file name" });
          return id;
        }
        const file = path && path !== ":memory:" ? path : null;
        return request({ op: "open", path: file, bytes: file ? files.get(file) : undefined });
      },
      [prefix + "execute"]: (connection, sql) => request({ op: "execute", connection, sql }),
      [prefix + "ready"]: id => !pending.has(id),
      [prefix + "error"]: id => results.get(id)?.error ?? null,
      [prefix + "names"]: id => results.get(id).names ?? null,
      [prefix + "types"]: id => results.get(id).types,
      [prefix + "rows"]: id => results.get(id).rows,
      [prefix + "release"]: id => results.delete(id),
      [prefix + "disconnect"]: connection => worker?.postMessage({ op: "close", connection }),
    },
    end() {
      ended = true;
      stop("Database closed");
      results.clear();
    },
  };
}
