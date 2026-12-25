// What a robot file holds: which sensors and motors are connected, how the robot is built, its world in the simulation, and the blocks.
export const SENSORS = ["1", "2", "3", "4"], MOTORS = ["A", "B", "C", "D"];
/** `modes`: what a sensor measures, by the number the firmware uses. */
export const DEVICES = {
  color: { port: "sensor", id: 29, modes: { reflect: 0, ambient: 1, color: 2 }, places: ["left", "middle", "right"] },
  ultrasonic: { port: "sensor", id: 30, modes: { distance: 0 }, places: ["front", "left", "right", "back"] },
  touch: { port: "sensor", id: 16, modes: { pressed: 0 }, places: ["front", "back"] },
  gyro: { port: "sensor", id: 32, modes: { angle: 0 }, places: [] },
  infrared: { port: "sensor", id: 33, modes: { proximity: 0 }, places: ["front", "left", "right", "back"] },
  large: { port: "motor", id: 7, modes: {}, places: [] },
  medium: { port: "motor", id: 8, modes: {}, places: [] },
};
export const deviceOf = id => Object.keys(DEVICES).find(k => DEVICES[k].id === id) ?? null;
export const emptyProject = () => ({
  version: 1, ports: { 1: { type: "touch" }, 2: { type: "gyro" }, 3: { type: "color" }, 4: { type: "ultrasonic" }, A: { type: "medium" }, B: { type: "large" }, C: { type: "large" } },
  drive: ["B", "C"], wheel: 5.6, track: 12, world: "table",
  blocks: { blocks: { languageVersion: 0, blocks: [{ type: "ev3_start", id: "start", x: 60, y: 60 }] } },
});

const number = (v, low, high, other) => Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : other;
/** The project in a text; what is missing or wrong is as in an empty one. Throws when it is not JSON. */
export function readProject(text) {
  const empty = emptyProject();
  if (!text.trim()) return empty;
  const p = JSON.parse(text);
  if (!p || typeof p !== "object" || !p.blocks || typeof p.blocks !== "object") throw new Error("no blocks");
  const ports = {};
  for (const [port, d] of Object.entries(p.ports ?? empty.ports)) {
    const kind = SENSORS.includes(port) ? "sensor" : MOTORS.includes(port) ? "motor" : null;
    if (kind && DEVICES[d?.type]?.port === kind) ports[port] = { type: d.type, ...DEVICES[d.type].places.includes(d.place) ? { place: d.place } : {} };
  }
  const drive = Array.isArray(p.drive) && p.drive.length === 2 && p.drive[0] !== p.drive[1] && p.drive.every(m => MOTORS.includes(m)) ? p.drive : empty.drive;
  return { version: 1, ports, drive, wheel: number(p.wheel, 1, 20, 5.6), track: number(p.track, 4, 40, 12), world: typeof p.world === "string" ? p.world : "table", blocks: p.blocks };
}
export const writeProject = p => JSON.stringify(p, null, 1) + "\n";
