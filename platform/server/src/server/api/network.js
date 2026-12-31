// One in-memory network per published task. The server assigns both ends of
// each connection. No addresses are resolved or opened on the host network.
import { hashOf, newId } from "../data.js";
import { no } from "./checks.js";

const LEASE = 15000, MAX_SOCKETS = 64, MAX_EVENTS = 256, MAX_TEXT = 4096;
const validPort = p => Number.isInteger(p) && p > 0 && p <= 65535;

export function createNetwork({ db, taskFor }) {
  const rooms = new Map(), budgets = new Map();

  // A new run or tab does not replenish the user's allowance.
  function spend(user, cost, now) {
    const last = budgets.get(user);
    const left = last ? Math.min(256, last.left + (now - last.at) / 10) : 256;
    if (left < cost) no(429, "wait");
    budgets.set(user, { left: left - cost, at: now });
  }

  function networkIP(task, user) {
    const now = Date.now();
    if (!task.network || !task.published || task.start > now || task.due && task.due <= now) return null;
    // The teacher has the first address. Membership numbers are unique within the class.
    const n = task.teacher === user.id ? 1 : db.get("SELECT rowid FROM members WHERE class = ? AND user = ?", task.class, user.id)?.rowid + 1;
    return n > 0 && n < 2 ** 24 ? [10, n >> 16, n >> 8 & 255, n & 255].join(".") : null;
  }

  function close(peer, id) {
    const other = peer.sockets.get(id);
    if (!other) return;
    peer.sockets.delete(id);
    if (other.listener) {
      peer.ports.delete(other.port);
    } else {
      if (other.source) peer.sources.delete(other.source);
      else other.peer.sources.delete(other.peer.sockets.get(other.id)?.source);
      other.peer.sockets.delete(other.id);
      enqueue(other.peer, { op: "closed", id: other.id });
    }
  }

  function leave(peer) {
    if (peer.room.get(peer.ip) !== peer) return;
    peer.room.delete(peer.ip);
    for (const id of peer.sockets.keys()) close(peer, id);
    if (!peer.room.size) rooms.delete(peer.task);
  }

  function enqueue(peer, event) {
    if (peer.events.length >= MAX_EVENTS || peer.size + (event.text?.length ?? 0) > 65536) {
      leave(peer);
      return;
    }
    peer.size += event.text?.length ?? 0;
    peer.events.push(event);
  }

  function command(peer, cmd) {
    const { op, id, ip, port, text } = cmd ?? {};
    if (!Number.isSafeInteger(id) || !id) no(400, "invalid");
    if (op === "close") return close(peer, id);
    if (op === "send") {
      if (typeof text !== "string" || text.length > MAX_TEXT || /[\r\n]/.test(text)) no(400, "invalid");
      const other = peer.sockets.get(id);
      if (other && !other.listener) enqueue(other.peer, { op: "line", id: other.id, text });
      return;
    }
    if (op !== "listen" && op !== "connect" || !validPort(port) || id < 1 || peer.sockets.has(id)) no(400, "invalid");
    const refused = () => enqueue(peer, { op: "closed", id });
    if (peer.sockets.size >= MAX_SOCKETS) return refused();
    if (op === "listen") {
      if (peer.ports.has(port)) return refused();
      peer.ports.set(port, id);
      peer.sockets.set(id, { listener: true, port });
    } else {
      const server = peer.room.get(ip), listener = server?.ports.get(port);
      if (!listener || server.expires <= Date.now() || server === peer || server.sockets.size >= MAX_SOCKETS) return refused();
      // Negative handles are allocated only by the relay for accepted sockets.
      const accepted = --server.next;
      while (peer.sources.has(peer.source)) peer.source = peer.source === 65535 ? 49152 : peer.source + 1;
      const source = peer.source;
      peer.source = source === 65535 ? 49152 : source + 1;
      peer.sources.add(source);
      peer.sockets.set(id, { peer: server, id: accepted, source });
      server.sockets.set(accepted, { peer, id });
      enqueue(server, { op: "accept", listener, id: accepted, ip: peer.ip, port: source });
    }
    enqueue(peer, { op: "ready", id });
  }

  function exchange({ user, id, token, body }) {
    const task = taskFor(user, id), ip = networkIP(task, user);
    if (!ip) no(404, "missing");
    const now = Date.now(), session = hashOf(token);
    const room = rooms.get(id) ?? new Map();
    let peer = room.get(ip);
    if (body.join === true) {
      spend(user.id, 8, now);
      if (peer) leave(peer);
      peer = { room, task: id, ip, user: user.id, session, run: newId(), expires: now + LEASE, next: 0, source: 49152,
        sockets: new Map(), ports: new Map(), sources: new Set(), events: [], size: 0 };
      room.set(ip, peer);
      rooms.set(id, room);
      return { run: peer.run };
    }
    if (!peer || peer.user !== user.id || peer.session !== session || peer.run !== body.run || peer.expires <= now) no(404, "missing");
    const commands = body.commands ?? [];
    if (!Array.isArray(commands) || commands.length > 64) no(400, "invalid");
    spend(user.id, commands.length + 1, now);
    peer.expires = now + LEASE;
    for (const cmd of commands) {
      command(peer, cmd);
      if (room.get(ip) !== peer) no(429, "wait");
    }
    if (body.leave) leave(peer);
    peer.size = 0;
    return { events: peer.events.splice(0) };
  }

  // A closed tab cannot always send a final request.
  const timer = setInterval(() => {
    for (const [user, budget] of budgets) if (Date.now() - budget.at > LEASE) budgets.delete(user);
    for (const room of rooms.values()) for (const peer of room.values()) {
      if (peer.expires <= Date.now()) leave(peer);
    }
  }, 1000);
  timer.unref();
  return {
    routes: { users: {
      "GET tasks/:id/network": ({ user, id }) => ({ networkIP: networkIP(taskFor(user, id), user) }),
      "POST tasks/:id/network": exchange,
    } },
    networkIP, resetNetwork: id => rooms.delete(id),
    stopNetworks() { clearInterval(timer); rooms.clear(); budgets.clear(); },
  };
}
