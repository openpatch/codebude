// The school app lends a run access to exactly one task. Only the first
// listen/connect joins it. Nothing from this run goes into an exported program.
const prefix = "nrw.Classroom.";

export function create(session) {
  const request = session.host.classroomNetwork;
  if (!request) return {};
  session.host.properties = { ...session.host.properties, "codebude.classroom": "true" };
  const sockets = new Map(), pending = [];
  let next = 1, run, timer, busy = false, ended = false, failed = false;

  function socket(id, state) {
    const s = { id, state, lines: [], incoming: [], outgoing: [], held: null,
      reordering: false, sendTimer: null, closed: false };
    sockets.set(id, s);
    return s;
  }

  function receive(event) {
    const s = sockets.get(event.id);
    if (event.op === "accept") {
      const listener = sockets.get(event.listener);
      if (!listener || listener.incoming.length >= 64) return queue({ op: "close", id: event.id });
      const incoming = socket(event.id, 1);
      incoming.ip = event.ip;
      incoming.port = event.port;
      listener.incoming.push(event.id);
    } else if (s) {
      if (event.op === "line") {
        if (s.lines.length >= 256) return close(event.id);
        s.lines.push(event.text);
      } else {
        s.state = event.op === "ready" ? 1 : -1;
        if (s.state < 0) {
          clearTimeout(s.sendTimer);
          s.sendTimer = null;
          s.outgoing.length = 0;
          s.held = null;
        }
      }
    }
  }

  // At most one request at a time, including the final batch on Stop.
  async function exchange() {
    if (busy || failed) return;
    busy = true;
    try {
      if (!run) run = (await request({ join: true })).run;
      // Even if all characters need JSON escaping, keep the final request
      // below the browser's 64 KiB keepalive limit.
      const commands = [];
      let size = 0;
      while (pending.length && commands.length < 64) {
        size += pending[0].text?.length ?? 0;
        if (size > 9000) break;
        commands.push(pending.shift());
      }
      const leave = ended && !pending.length;
      const { events } = await request({ run, commands, leave }, { keepalive: leave });
      if (leave) return;
      for (const event of events) receive(event);
      if (!sockets.size && !pending.length && !ended) {
        await request({ run, leave: true });
        run = undefined;
      }
      if (pending.length || run) timer = setTimeout(exchange, ended || pending.length ? 0 : 150);
    } catch {
      failed = true;
      for (const s of sockets.values()) s.state = -1;
    } finally {
      busy = false;
    }
  }

  function queue(command) {
    if (failed || ended) return;
    if (pending.length >= 256) throw new Error("Classroom network send queue full");
    pending.push(command);
    if (!busy) {
      clearTimeout(timer);
      timer = setTimeout(exchange, 0);
    }
  }

  function open(op, port, ip) {
    if (failed || ended || port <= 0 || port > 65535 || ip?.length > 15) return 0;
    const id = next++;
    socket(id, 0);
    queue({ op, id, ip, port });
    return id;
  }

  /** Schedule the next outgoing line or held-line release for one socket. */
  function schedule(s) {
    if (s.closed) return;
    clearTimeout(s.sendTimer);
    s.sendTimer = null;
    let due = Infinity;
    if (s.outgoing.length) due = s.outgoing[0].due;
    if (s.held) due = Math.min(due, s.held.due + (s.reordering ? 50 : 0));
    if (!Number.isFinite(due)) return;
    const wait = Math.max(0, due - Date.now());
    // Preserve the old immediate path when no simulation is requested.
    if (!wait && !s.held) return flush(s);
    s.sendTimer = setTimeout(() => { s.sendTimer = null; flush(s); }, wait);
  }

  /** Move due lines to the relay queue, retaining per-socket order. */
  function flush(s, force = false) {
    if (s.closed && !force) return;
    const now = Date.now();
    if (s.held && (force || !s.reordering || s.state < 0 || now >= s.held.due + 50)) {
      s.outgoing.push(s.held);
      s.held = null;
    }
    while (s.outgoing.length && (force || s.outgoing[0].due <= now)) {
      const line = s.outgoing[0];
      queue({ op: "send", id: s.id, text: line.text });
      s.outgoing.shift();
    }
    if (!force) schedule(s);
  }

  function close(id) {
    const s = sockets.get(id);
    if (!s) return;
    s.closed = true;
    clearTimeout(s.sendTimer);
    s.sendTimer = null;
    // A close follows all accepted lines, even when their delay has not elapsed.
    if (s.state >= 0) flush(s, true);
    s.outgoing.length = 0;
    s.held = null;
    sockets.delete(id);
    for (const child of s.incoming) close(child);
    if (s.state >= 0) queue({ op: "close", id });
    s.state = -1;
  }

  function end() {
    if (ended) return;
    ended = true;
    globalThis.removeEventListener?.("pagehide", end);
    clearTimeout(timer);
    for (const s of sockets.values()) {
      clearTimeout(s.sendTimer);
      s.sendTimer = null;
      s.closed = true;
      s.outgoing.length = 0;
      s.held = null;
    }
    if (run || pending.length) void exchange();
  }

  globalThis.addEventListener?.("pagehide", end);
  return {
    natives: {
      [prefix + "listen"]: port => open("listen", port),
      [prefix + "connect"]: (ip, port) => open("connect", port, ip),
      [prefix + "status"]: id => sockets.get(id)?.state ?? -1,
      [prefix + "accept"]: id => sockets.get(id)?.incoming.shift() ?? 0,
      [prefix + "ip"]: id => sockets.get(id).ip,
      [prefix + "port"]: id => sockets.get(id).port,
      [prefix + "send"](id, text, delayMs = 0, lossProbability = 0, reordering = false) {
        if (text.length > 4096) throw new Error("Classroom network line exceeds 4096 characters");
        const s = sockets.get(id);
        if (s?.state !== 1 || s.closed) return;
        if (lossProbability > 0 && Math.random() < lossProbability) return;
        if (s.outgoing.length + (s.held ? 1 : 0) >= 256) throw new Error("Classroom network send queue full");
        const line = { text, due: Date.now() + Math.max(0, delayMs) };
        s.reordering = reordering;
        if (!s.held && reordering && Math.random() < 0.5) s.held = line;
        else {
          s.outgoing.push(line);
          if (s.held) {
            s.outgoing.push(s.held);
            s.held = null;
          }
        }
        schedule(s);
      },
      [prefix + "read"]: id => sockets.get(id)?.lines.shift() ?? null,
      [prefix + "close"]: close,
    },
    end,
  };
}
