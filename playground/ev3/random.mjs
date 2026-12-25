// Random programs of blocks for ev3-test.mjs, and what a program tells its robot.
import { Machine } from "../../packages/ev3/src/machine.js";

/** Always the same numbers for the same seed. */
function numbers(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export function randomProject(seed) {
  const random = numbers(seed), pick = (...a) => a[Math.floor(random() * a.length)], chance = p => random() < p;
  let id = 0;
  const make = (type, fields = {}, inputs = {}) => ({ type, id: `b${id++}`, fields, inputs: Object.fromEntries(Object.entries(inputs).filter(([, v]) => v).map(([k, block]) => [k, { block }])) });
  const number = v => make("ev3_number", { NUM: v }), amount = () => pick(0, 1, 2, 5, 7.5, 100, -3, 0.25, 1000, -120, 33.3, 40000), port = () => pick("A", "B", "C", "D"), sensor = () => pick("1", "2", "3", "4"), variable = () => ({ id: pick("u", "v", "w") });
  const steer = () => number(pick(0, 0, 30, -30, 100, -100, 50, 250, -50));
  const value = depth => {
    if (depth <= 0 || chance(0.4)) return number(amount());
    return pick(
      () => make("ev3_add", { OP: pick("ADD", "SUB", "MUL", "DIV") }, { A: value(depth - 1), B: value(depth - 1) }),
      () => make("ev3_mod", {}, { A: value(depth - 1), B: value(depth - 1) }),
      () => make("ev3_math", { OP: pick("FLOOR", "CEIL", "ROUND", "ABS", "SQRT") }, { A: value(depth - 1) }),
      () => make("ev3_get", { VAR: variable() }), () => make("ev3_get", { VAR: variable() }),
      () => make("ev3_reflect", { PORT: sensor() }), () => make("ev3_color", { PORT: sensor() }), () => make("ev3_distance", { PORT: sensor() }), () => make("ev3_angle", { PORT: sensor() }), () => make("ev3_ambient", { PORT: sensor() }), () => make("ev3_proximity", { PORT: sensor() }),
      () => make("ev3_motor_degrees", { PORT: port() }), () => make("ev3_motor_speed", { PORT: port() }), () => { const v = number(pick(3, -8, 200)); return make("ev3_random", {}, { A: v, B: v }); },
    )();
  };
  const condition = depth => depth > 0 && chance(0.4) ? pick(
    () => make("ev3_and", {}, { A: condition(depth - 1), B: condition(depth - 1) }), () => make("ev3_or", {}, { A: condition(depth - 1), B: condition(depth - 1) }), () => make("ev3_not", {}, { A: condition(depth - 1) }))()
    : pick(
      () => make("ev3_compare", { OP: pick("LT", "GT", "EQ") }, { A: value(2), B: value(1) }), () => make("ev3_is_reflect", { PORT: sensor(), OP: pick("LT", "GT", "EQ") }, { VALUE: number(pick(3, 9, 20)) }),
      () => make("ev3_is_distance", { PORT: sensor(), OP: pick("LT", "GT"), UNIT: pick("cm", "in") }, { VALUE: number(pick(3, 9, 20)) }), () => make("ev3_is_color", { PORT: sensor(), COLOR: pick("black", "red", "none", "white") }),
      () => make("ev3_is_pressed", { PORT: sensor(), STATE: pick("pressed", "released") }), () => make("ev3_button", { BUTTON: pick("up", "center", "left") }), () => chance(0.3) ? null : make("ev3_compare", { OP: "GT" }, { A: value(1), B: number(1) }))();
  const chain = blocks => {
    blocks.forEach((b, i) => { if (blocks[i + 1]) b.next = { block: blocks[i + 1] }; });
    return blocks[0];
  };
  const body = depth => chain(Array.from({ length: 1 + Math.floor(random() * 4) }, () => statement(depth)));
  const statement = depth => {
    const simple = () => pick(
      () => make("ev3_drive_motors", pick({ LEFT: "B", RIGHT: "C" }, { LEFT: "D", RIGHT: "A" }, { LEFT: "C", RIGHT: "B" })), () => make("ev3_drive_speed", {}, { SPEED: value(1) }),
      () => make("ev3_drive_for", { DIRECTION: pick("forward", "back"), UNIT: pick("rotations", "degrees", "seconds", "cm", "in") }, { AMOUNT: value(1), STEER: steer() }),
      () => make("ev3_steer_for", { UNIT: pick("rotations", "seconds", "cm") }, { AMOUNT: value(1), STEER: steer(), SPEED: value(1) }), () => make("ev3_steer", {}, { STEER: value(1) }), () => make("ev3_steer_speed", {}, { STEER: steer(), SPEED: value(1) }), () => make("ev3_drive_stop"),
      () => make("ev3_motor_for", { PORT: port(), DIRECTION: pick("cw", "ccw"), UNIT: pick("rotations", "degrees", "seconds") }, { AMOUNT: value(1) }), () => make("ev3_motor_start", { PORT: port(), DIRECTION: pick("cw", "ccw") }), () => make("ev3_motor_start_speed", { PORT: port() }, { SPEED: value(1) }),
      () => make("ev3_motor_stop", { PORT: port() }), () => make("ev3_motor_set_speed", { PORT: port() }, { SPEED: value(1) }), () => make("ev3_motor_reset", { PORT: port() }),
      () => make("ev3_text", { TEXT: pick("hello", "Grüße", ""), LINE: pick("1", "4", "8") }), () => make("ev3_show", { LINE: pick("1", "5") }, { VALUE: value(3) }), () => make("ev3_show", { LINE: "2" }, { VALUE: value(3) }), () => make("ev3_clear"), () => make("ev3_light", { LIGHT: pick("red", "off", "green_flash") }),
      () => make("ev3_beep", {}, { FREQUENCY: number(440), TIME: value(1) }), () => make("ev3_wait", {}, { TIME: number(pick(0, 0.002, -1)) }), () => make("ev3_gyro_reset", { PORT: sensor() }), () => make("ev3_timer_reset"),
      () => make("ev3_set", { VAR: variable() }, { VALUE: value(3) }), () => make("ev3_change", { VAR: variable() }, { VALUE: value(2) }), () => make("ev3_call", { NAME: "mine" }))();
    if (depth <= 0 || chance(0.6)) return simple();
    return pick(
      () => make("ev3_repeat", {}, { TIMES: number(pick(0, 2, 3, 2.5)), DO: body(depth - 1) }), () => make("ev3_until", {}, { IF: condition(2), DO: body(depth - 1) }), () => make("ev3_if", {}, { IF: condition(2), DO: body(depth - 1) }),
      () => make("ev3_if_else", {}, { IF: condition(2), DO: body(depth - 1), ELSE: body(depth - 1) }), () => make("ev3_wait_until", {}, { IF: condition(2) }), () => make("ev3_forever", {}, { DO: body(depth - 1) }), () => make("ev3_stop", { WHAT: pick("all", "stack", "others") }))();
  };
  const own = chain([make("ev3_define", { NAME: "mine" }), make("ev3_show", { LINE: "7" }, { VALUE: value(2) }), make("ev3_change", { VAR: variable() }, { VALUE: value(1) })]);
  const start = chain([make("ev3_start"), body(3), ].flatMap((b, i) => i ? list(b) : [b]));
  return { version: 1, ports: {}, drive: pick(["B", "C"], ["D", "A"]), wheel: 5.6, track: 12, world: "table", blocks: { blocks: { blocks: [start, own] } } };
}
const list = b => {
  const all = [];
  for (; b; b = b.next?.block) all.push(b);
  return all;
};

/** What a program does, with the same pretended robot as in lego.c. */
export function told(bytes) {
  const lines = [], end = {};
  let reads = 0, now = 0, turns = 0;
  const log = (...words) => {
    lines.push(words.join(" "));
    if (lines.length >= 400) throw end;
  };
  const read = () => { if (++reads > 3000) throw end; };
  const robot = {
    get now() { return now; }, isSounding: false,
    light: v => log("light", v), tone: (v, f, d) => log("tone", v, f, d), silence: () => log("silence"),
    isPressed(b) { read(); return (reads + b) % 3 === 0; },
    measure(port, mode) { read(); return port === 3 ? NaN : (reads * 7 + port * 13 + mode * 5) % 23 * (mode === 2 ? 0.25 : 1.5); },
    display: { update: () => log("update"), text: (c, x, y, s) => log("text", c, x, y, s), fill: (...a) => log("fill", ...a) },
    motors: {
      stop: (n, b) => log("stop", n, b), speed: (n, v) => log("speed", n, v), start: n => log("start", n), isBusy: n => log("ready", n), reset: n => log("reset", n),
      read: n => ({ speed: n * 11 - 9, degrees: 0 }), count: n => n * 1000 - 700,
      turn: (n, v, a, b) => log("turn", n, v, a, b), time: (n, v, a, b) => log("time", n, v, a, b), together: (n, v, t, a, isTime, b) => log("together", n, v, t, a, isTime ? 1 : 0, b),
    },
  };
  const machine = new Machine(bytes, robot, () => 0);
  try { while (!machine.isOver) { if (machine.turn()) now += 1; if (++turns > 5000) throw end; } } catch (e) {
    if (e !== end) throw e;
    return [...lines, "..."];
  }
  return [...lines, "over"];
}
