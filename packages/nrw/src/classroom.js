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
    const s = { id, state, lines: [], incoming: [] };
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
      } else s.state = event.op === "ready" ? 1 : -1;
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

  function close(id) {
    const s = sockets.get(id);
    if (!s) return;
    sockets.delete(id);
    for (const child of s.incoming) close(child);
    if (s.state >= 0) queue({ op: "close", id });
  }

  function end() {
    if (ended) return;
    ended = true;
    globalThis.removeEventListener?.("pagehide", end);
    clearTimeout(timer);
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
      [prefix + "send"](id, text) {
        if (text.length > 4096) throw new Error("Classroom network line exceeds 4096 characters");
        if (sockets.get(id)?.state === 1) queue({ op: "send", id, text });
      },
      [prefix + "read"]: id => sockets.get(id)?.lines.shift() ?? null,
      [prefix + "close"]: close,
    },
    end,
  };
}
