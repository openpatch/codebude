// From blocks to a program for the EV3. Every number is a 32-bit float; conditions are jumps, so that nothing is measured that does not matter.
import { Code, OP, SUB, float, global, int, link, local, string } from "./bytecode.js";
import { DEVICES, MOTORS, SENSORS } from "./project.js";

const MAX_TEXT = 40, BRAKE = int(1), LAYER = int(0);
/** The light around the buttons. */
export const LIGHTS = { off: 0, green: 1, red: 2, orange: 3, green_flash: 4, red_flash: 5, orange_flash: 6 };
export const BUTTONS = { up: 1, center: 2, down: 3, right: 4, left: 5 };
export const COLORS = ["none", "black", "blue", "green", "yellow", "red", "white", "brown"];
const READS = { ev3_reflect: ["color", "reflect"], ev3_ambient: ["color", "ambient"], ev3_color: ["color", "color"], ev3_distance: ["ultrasonic", "distance"], ev3_angle: ["gyro", "angle"], ev3_proximity: ["infrared", "proximity"] };
const COMPARE = { LT: OP.JR_LTF, GT: OP.JR_GTF, EQ: OP.JR_EQF };

/** Something wrong with a block. `words`: name of the text in blocks.js, and what it speaks about. */
export class BlockProblem extends Error {
  constructor(id, words, ...about) {
    super(words);
    Object.assign(this, { id, words, about });
  }
}

/** All blocks below this one, too. */
export function* everyBlock(block) {
  for (let b = block; b; b = b.next?.block) {
    yield b;
    for (const input of Object.values(b.inputs ?? {})) yield* everyBlock(input.block ?? input.shadow);
  }
}
const isOff = b => b.enabled === false || b.disabledReasons?.length > 0;

class Thread {
  code = new Code(); #free = []; #inside = [];

  constructor(program) { this.program = program; }

  /** A variable for a number, for as long as `use` runs. */
  #temporary(use) {
    const at = this.#free.pop() ?? this.code.room(4);
    try { return use(local(at)); } finally { this.#free.push(at); }
  }
  #temporaries(n, use, ...have) { return n ? this.#temporary(t => this.#temporaries(n - 1, use, ...have, t)) : use(...have); }

  // ---- numbers

  /** Puts the value of an input into `to`. An empty hole is 0. */
  #number(block, name, to) {
    const input = block.inputs?.[name], b = input?.block ?? input?.shadow;
    if (!b || isOff(b)) return void this.code.op(OP.MOVEF_F, float(0), to);
    this.#value(b, to);
  }
  /** The value of an input if it is known already. */
  #known(block, name) {
    const input = block.inputs?.[name], b = input?.block ?? input?.shadow;
    if (!b || isOff(b)) return 0;
    return b.type === "ev3_number" ? Number(b.fields?.NUM) || 0 : null;
  }
  /** Gives the value of an input to `use` as an operand. */
  #operand(block, name, use) {
    const known = this.#known(block, name);
    if (known !== null) return use(float(known), known);
    return this.#temporary(t => {
      this.#number(block, name, t);
      return use(t, null);
    });
  }

  #value(b, to) {
    const c = this.code, f = b.fields ?? {}, type = b.type;
    const two = op => this.#operand(b, "A", x => this.#operand(b, "B", y => c.op(op, x, y, to)));
    if (type === "ev3_number") return c.op(OP.MOVEF_F, float(Number(f.NUM) || 0), to);
    if (READS[type]) {
      this.#read(b, ...READS[type], to);
      if (type === "ev3_angle") c.op(OP.SUBF, to, this.program.gyro(f.PORT), to);
      return;
    }
    switch (type) {
      case "ev3_add": return two({ ADD: OP.ADDF, SUB: OP.SUBF, MUL: OP.MULF, DIV: OP.DIVF }[f.OP] ?? OP.ADDF);
      case "ev3_mod": return this.#operand(b, "A", x => this.#operand(b, "B", y => this.#temporary(t => {
        c.op(OP.DIVF, x, y, t);
        c.op(OP.MATH, int(SUB.MATH.FLOOR), t, t);
        c.op(OP.MULF, t, y, t);
        c.op(OP.SUBF, x, t, to);
      })));
      case "ev3_random": return this.#operand(b, "A", x => this.#operand(b, "B", y => this.#temporaries(2, (low, high) => {
        c.op(OP.MOVEF_16, x, low);
        c.op(OP.MOVEF_16, y, high);
        c.op(OP.RANDOM, low, high, low);
        c.op(OP.MOVE16_F, low, to);
      })));
      case "ev3_math": return this.#operand(b, "A", x => c.op(OP.MATH, int(SUB.MATH[f.OP] ?? SUB.MATH.ROUND), x, to));
      case "ev3_get": return c.op(OP.MOVEF_F, this.program.variable(b), to);
      case "ev3_motor_degrees": return this.#temporary(t => {
        c.op(OP.OUTPUT_GET_COUNT, LAYER, int(MOTORS.indexOf(f.PORT)), t);
        c.op(OP.MOVE32_F, t, to);
      });
      case "ev3_motor_speed": return this.#temporaries(2, (speed, t) => {
        c.op(OP.OUTPUT_READ, LAYER, int(MOTORS.indexOf(f.PORT)), speed, t);
        c.op(OP.MOVE8_F, speed, to);
      });
      case "ev3_timer": return this.#temporary(t => {
        c.op(OP.TIMER_READ, t);
        c.op(OP.SUB32, t, this.program.clock, t);
        c.op(OP.MOVE32_F, t, to);
        c.op(OP.DIVF, to, float(1000), to);
      });
    }
    // a condition as a number: 1 or 0
    const no = c.label();
    c.op(OP.MOVEF_F, float(0), to);
    this.#unless(b, no);
    c.op(OP.MOVEF_F, float(1), to);
    c.set(no);
  }

  /** The sensor that is there tells its type; the firmware waits until it has changed its mode. */
  #read(b, type, mode, to) {
    this.program.uses(b, type);
    this.code.op(OP.INPUT_DEVICE, int(SUB.INPUT_DEVICE.READY_SI), LAYER, int(SENSORS.indexOf(b.fields.PORT)), int(0), int(DEVICES[type].modes[mode]), int(1), to);
  }

  // ---- conditions

  /** Jumps to `no` unless the condition holds. An empty hole does not hold. */
  #unless(b, no) {
    const c = this.code;
    if (!b || isOff(b)) return c.jump(OP.JR, [], no);
    const f = b.fields ?? {}, input = name => b.inputs?.[name]?.block, yes = c.label();
    const compare = (op, x, y) => {
      c.jump(COMPARE[op] ?? OP.JR_LTF, [x, y], yes);
      c.jump(OP.JR, [], no);
      c.set(yes);
    };
    const sensor = (type, mode, value) => this.#temporary(t => {
      this.#read(b, type, mode, t);
      value(t);
    });
    switch (b.type) {
      case "ev3_and":
        this.#unless(input("A"), no);
        return this.#unless(input("B"), no);
      case "ev3_or": {
        const second = c.label();
        this.#unless(input("A"), second);
        c.jump(OP.JR, [], yes);
        c.set(second);
        this.#unless(input("B"), no);
        return c.set(yes);
      }
      case "ev3_not":
        this.#unless(input("A"), yes);
        c.jump(OP.JR, [], no);
        return c.set(yes);
      case "ev3_compare": return this.#operand(b, "A", x => this.#operand(b, "B", y => compare(f.OP, x, y)));
      case "ev3_is_reflect": return this.#operand(b, "VALUE", v => sensor("color", "reflect", t => compare(f.OP, t, v)));
      case "ev3_is_distance": return this.#operand(b, "VALUE", v => sensor("ultrasonic", "distance", t => {
        if (f.UNIT === "in") c.op(OP.DIVF, t, float(2.54), t);
        compare(f.OP, t, v);
      }));
      case "ev3_is_color": return sensor("color", "color", t => compare("EQ", t, float(Math.max(0, COLORS.indexOf(f.COLOR)))));
      case "ev3_is_pressed": return sensor("touch", "pressed", t => compare(f.STATE === "released" ? "LT" : "GT", t, float(0.5)));
      case "ev3_button": return this.#temporary(t => {
        c.op(OP.UI_BUTTON, int(SUB.UI_BUTTON.PRESSED), int(BUTTONS[f.BUTTON] ?? 2), t);
        c.jump(OP.JR_FALSE, [t], no);
      });
      default: return this.#temporary(t => {
        this.#value(b, t);
        c.jump(OP.JR_EQF, [t, float(0)], no);
      });
    }
  }

  // ---- movement

  /** Processors disagree about what does not fit into 32 bits. */
  #whole(from, to) {
    const c = this.code, fits = c.label(), done = c.label();
    c.jump(OP.JR_LTF, [from, float(1e9)], fits);
    c.jump(OP.JR_GTF, [from, float(0)], done); // not for "not a number"
    c.set(fits);
    c.op(OP.MOVEF_32, from, to);
    const end = c.label();
    c.jump(OP.JR, [], end);
    c.set(done);
    c.op(OP.MOVEF_32, float(1e9), to);
    c.set(end);
  }
  /** Whole numbers for an instruction, from floats. */
  #speed(from, to) { this.code.op(OP.MOVEF_8, from, to); }

  /**
   * An amount with its unit and a speed become degrees or milliseconds and the sign of the speed. Nothing happens for 0: for the firmware that would be "for ever".
   * `use(speed, amount, isTime)`
   */
  #amount(b, speed, use) {
    const c = this.code, unit = b.fields?.UNIT, isTime = unit === "seconds";
    const factor = { rotations: 360, degrees: 1, seconds: 1000, cm: 360 / (Math.PI * this.program.project.wheel), in: 2.54 * 360 / (Math.PI * this.program.project.wheel) }[unit] ?? 1;
    const over = c.label(), positive = c.label();
    this.#operand(b, "AMOUNT", v => this.#temporaries(3, (amount, fast, whole) => {
      c.op(OP.MULF, v, float(factor), amount);
      c.op(OP.MOVEF_F, speed, fast);
      c.jump(OP.JR_GTF, [amount, float(0)], positive);
      c.op(OP.SUBF, float(0), amount, amount);
      // seconds cannot be negative, a way can
      if (isTime) c.jump(OP.JR, [], over);
      else c.op(OP.SUBF, float(0), fast, fast);
      c.set(positive);
      c.op(OP.ADDF, amount, float(0.5), amount);
      this.#whole(amount, whole);
      c.jump(OP.JR_LTEQ32, [whole, int(0)], over);
      this.#speed(fast, fast);
      const moves = c.label();
      c.jump(OP.JR_NEQ8, [fast, int(0)], moves);
      c.jump(OP.JR, [], over);
      c.set(moves);
      use(fast, whole, isTime);
    }));
    c.set(over);
  }

  /** Steering from -100 (on the spot to the left) to 100. The firmware counts to 200, seen from the motor with the lower port. */
  #turn(b, use) {
    this.#operand(b, "STEER", v => this.#temporary(t => {
      const c = this.code, p = this.program;
      c.op(OP.MULF, v, p.flip, t);
      const low = c.label(), high = c.label();
      c.jump(OP.JR_GTF, [t, float(-200)], low);
      c.op(OP.MOVEF_F, float(-200), t);
      c.set(low);
      c.jump(OP.JR_LTF, [t, float(200)], high);
      c.op(OP.MOVEF_F, float(200), t);
      c.set(high);
      c.op(OP.MOVEF_16, t, t);
      use(t);
    }));
  }
  #direction(b, speed, use) {
    if (!["back", "ccw"].includes(b.fields?.DIRECTION)) return use(speed);
    this.#temporary(t => {
      this.code.op(OP.SUBF, float(0), speed, t);
      use(t);
    });
  }
  #startMoving(b, speed) {
    this.#turn(b, turn => this.#temporary(t => {
      this.#speed(speed, t);
      this.code.op(OP.OUTPUT_STEP_SYNC, LAYER, this.program.mask, t, turn, int(0), BRAKE);
    }));
  }

  // ---- statements

  stack(b) {
    for (; b; b = b.next?.block) {
      if (isOff(b)) continue;
      // jumps reach 32 kB
      if (this.code.bytes.length > 30000) throw new BlockProblem(b.id, "tooLong");
      this.code.mark(b.id);
      this.#statement(b);
    }
  }
  #repeat(body) {
    const c = this.code, top = c.label(), end = c.label();
    c.set(top);
    body(end);
    c.jump(OP.JR, [], top);
    c.set(end);
  }
  #statement(b) {
    const c = this.code, p = this.program, f = b.fields ?? {}, port = MOTORS.indexOf(f.PORT), nos = int(1 << Math.max(0, port)), inner = name => b.inputs?.[name]?.block;
    const motor = () => p.uses(b, "motor");
    switch (b.type) {
      case "ev3_drive_motors": {
        const left = MOTORS.indexOf(f.LEFT), right = MOTORS.indexOf(f.RIGHT);
        if (left === right) throw new BlockProblem(b.id, "sameMotor", f.LEFT);
        p.uses(b, "motor", f.LEFT);
        p.uses(b, "motor", f.RIGHT);
        return p.setDrive(c, left, right);
      }
      case "ev3_drive_speed": return this.#number(b, "SPEED", p.driveSpeed);
      case "ev3_drive_for": return this.#direction(b, p.driveSpeed, speed => this.#drive(b, speed));
      case "ev3_steer_for": return this.#operand(b, "SPEED", speed => this.#drive(b, speed));
      case "ev3_steer": return this.#startMoving(b, p.driveSpeed);
      case "ev3_steer_speed": return this.#operand(b, "SPEED", speed => this.#startMoving(b, speed));
      case "ev3_drive_stop": return c.op(OP.OUTPUT_STOP, LAYER, p.mask, BRAKE);

      case "ev3_motor_for": motor(); return this.#direction(b, p.motorSpeed(port), speed => this.#amount(b, speed, (fast, amount, isTime) => {
        c.op(isTime ? OP.OUTPUT_TIME_SPEED : OP.OUTPUT_STEP_SPEED, LAYER, nos, fast, int(0), amount, int(0), BRAKE);
        c.op(OP.OUTPUT_READY, LAYER, nos);
      }));
      case "ev3_motor_start": motor(); return this.#direction(b, p.motorSpeed(port), speed => this.#startMotor(nos, speed));
      case "ev3_motor_start_speed": motor(); return this.#operand(b, "SPEED", speed => this.#startMotor(nos, speed));
      case "ev3_motor_stop": motor(); return c.op(OP.OUTPUT_STOP, LAYER, nos, BRAKE);
      case "ev3_motor_set_speed": motor(); return this.#number(b, "SPEED", p.motorSpeed(port));
      case "ev3_motor_reset": motor(); return c.op(OP.OUTPUT_CLR_COUNT, LAYER, nos);

      case "ev3_text": return this.#line(b, y => c.op(OP.UI_DRAW, int(SUB.UI_DRAW.TEXT), int(1), int(2), int(y), string(String(f.TEXT ?? "").slice(0, MAX_TEXT))));
      case "ev3_show": return this.#operand(b, "VALUE", v => this.#line(b, y => {
        const text = local(p.textRoom(this));
        c.op(OP.STRINGS, int(SUB.STRINGS.VALUE_FORMATTED), v, string("%g"), int(20), text);
        c.op(OP.UI_DRAW, int(SUB.UI_DRAW.TEXT), int(1), int(2), int(y), text);
      }));
      case "ev3_clear":
        c.op(OP.UI_DRAW, int(SUB.UI_DRAW.FILLWINDOW), int(0), int(0), int(0));
        return c.op(OP.UI_DRAW, int(SUB.UI_DRAW.UPDATE));
      case "ev3_light": return c.op(OP.UI_WRITE, int(SUB.UI_WRITE.LED), int(LIGHTS[f.LIGHT] ?? 1));
      case "ev3_beep": return this.#operand(b, "TIME", time => this.#operand(b, "FREQUENCY", frequency => this.#temporaries(2, (hz, ms) => {
        c.op(OP.MOVEF_16, frequency, hz);
        c.op(OP.MULF, time, float(1000), ms);
        c.op(OP.MOVEF_16, ms, ms);
        c.op(OP.SOUND, int(SUB.SOUND.TONE), int(60), hz, ms);
        c.op(OP.SOUND_READY);
      })));

      case "ev3_wait": return this.#operand(b, "TIME", v => this.#temporaries(2, (ms, timer) => {
        const over = c.label(), waits = c.label();
        c.op(OP.MULF, v, float(1000), ms);
        c.jump(OP.JR_GTF, [ms, float(0)], waits);
        c.jump(OP.JR, [], over);
        c.set(waits);
        this.#whole(ms, ms);
        c.op(OP.TIMER_WAIT, ms, timer);
        c.op(OP.TIMER_READY, timer);
        c.set(over);
      }));
      case "ev3_wait_until": {
        const top = c.label();
        c.set(top);
        return this.#unless(inner("IF"), top);
      }
      case "ev3_repeat": return this.#temporary(left => {
        this.#operand(b, "TIMES", v => c.op(OP.MATH, int(SUB.MATH.ROUND), v, left));
        this.#whole(left, left);
        this.#repeat(end => {
          c.jump(OP.JR_LTEQ32, [left, int(0)], end);
          c.op(OP.SUB32, left, int(1), left);
          this.stack(inner("DO"));
        });
      });
      case "ev3_forever": return this.#repeat(() => this.stack(inner("DO")));
      case "ev3_until": return this.#repeat(end => {
        const go = c.label();
        this.#unless(inner("IF"), go);
        c.jump(OP.JR, [], end);
        c.set(go);
        this.stack(inner("DO"));
      });
      case "ev3_if": case "ev3_if_else": {
        const no = c.label(), end = c.label();
        this.#unless(inner("IF"), no);
        this.stack(inner("DO"));
        c.jump(OP.JR, [], end);
        c.set(no);
        this.stack(inner("ELSE"));
        return c.set(end);
      }
      case "ev3_stop":
        if (f.WHAT === "stack") return c.jump(OP.JR, [], this.end);
        if (f.WHAT === "others") return p.stopOthers(this);
        return p.stop(c);

      case "ev3_gyro_reset": return this.#read(b, "gyro", "angle", p.gyro(f.PORT));
      case "ev3_timer_reset": return c.op(OP.TIMER_READ, p.clock);
      case "ev3_set": return this.#temporary(t => {
        this.#number(b, "VALUE", t);
        c.op(OP.MOVEF_F, t, p.variable(b));
      });
      case "ev3_change": return this.#operand(b, "VALUE", v => c.op(OP.ADDF, p.variable(b), v, p.variable(b)));
      case "ev3_call": {
        const name = f.NAME, body = p.own.get(name);
        if (!body) throw new BlockProblem(b.id, "noBlock", name);
        // an own block is put in where it is used
        if (this.#inside.includes(name)) throw new BlockProblem(b.id, "callsItself", name);
        this.#inside.push(name);
        this.stack(body.next?.block);
        return void this.#inside.pop();
      }
    }
    throw new BlockProblem(b.id, "unknown", b.type);
  }
  #drive(b, speed) {
    this.#turn(b, turn => this.#amount(b, speed, (fast, amount, isTime) => {
      this.code.op(isTime ? OP.OUTPUT_TIME_SYNC : OP.OUTPUT_STEP_SYNC, LAYER, this.program.mask, fast, turn, amount, BRAKE);
      this.code.op(OP.OUTPUT_READY, LAYER, this.program.mask);
    }));
  }
  #startMotor(nos, speed) {
    this.#temporary(t => {
      this.#speed(speed, t);
      this.code.op(OP.OUTPUT_SPEED, LAYER, nos, t);
      this.code.op(OP.OUTPUT_START, LAYER, nos);
    });
  }
  #line(b, draw) {
    const y = (Math.min(8, Math.max(1, Number(b.fields?.LINE) || 1)) - 1) * 15 + 4;
    this.code.op(OP.UI_DRAW, int(SUB.UI_DRAW.FILLRECT), int(0), int(0), int(y - 2), int(178), int(14));
    draw(y);
    this.code.op(OP.UI_DRAW, int(SUB.UI_DRAW.UPDATE));
  }
}

class Program {
  own = new Map(); warnings = []; #globals = 0; #variables = new Map(); #gyros = new Map(); #names; #threads = []; #rooms = new Map();

  constructor(project) {
    this.project = project;
    this.#names = new Map((project.blocks.variables ?? []).map(v => [v.id, v.name]));
    this.clock = global(this.#room(4));
    this.driveSpeed = global(this.#room(4));
    this.flip = global(this.#room(4));
    this.#speeds = MOTORS.map(() => global(this.#room(4)));
    this.left = global(this.#room(4)); // stacks that still run
    this.mask = global(this.#room(4));
  }
  #speeds;
  #room(size) { return (this.#globals += size) - size; }
  motorSpeed(port) { return this.#speeds[port] ?? this.#speeds[0]; }
  #of(map, key) {
    if (!map.has(key)) map.set(key, global(this.#room(4)));
    return map.get(key);
  }
  gyro(port) { return this.#of(this.#gyros, port); }
  variable(b) {
    const v = b.fields?.VAR;
    return this.#of(this.#variables, v?.id ?? v ?? "");
  }
  /** Where a thread writes its numbers as text. */
  textRoom(thread) {
    if (!this.#rooms.has(thread)) this.#rooms.set(thread, thread.code.room(20));
    return this.#rooms.get(thread);
  }
  /** Notes when something else is connected. */
  uses(b, type, port = b.fields?.PORT) {
    const there = this.project.ports[port]?.type;
    if (type === "motor" ? there : there === type) return;
    this.warnings.push(new BlockProblem(b.id, there ? "otherDevice" : "nothingThere", port, type));
  }
  setDrive(c, left, right) {
    c.op(OP.MOVE8_8, int(1 << left | 1 << right), this.mask);
    c.op(OP.MOVEF_F, float(left < right ? 2 : -2), this.flip);
  }
  stop(c) {
    // the motors would go on
    c.op(OP.OUTPUT_STOP, LAYER, int(15), int(0));
    c.op(OP.SOUND, int(SUB.SOUND.BREAK));
    c.op(OP.PROGRAM_STOP, int(-1));
  }
  stopOthers(mine) {
    this.#threads.forEach((t, i) => {
      if (t === mine) return;
      const gone = mine.code.label();
      mine.code.jump(OP.JR_EQ8, [this.running(i), int(0)], gone);
      mine.code.op(OP.OBJECT_STOP, int(i + 1));
      mine.code.op(OP.MOVE8_8, int(0), this.running(i));
      mine.code.op(OP.SUB32, this.left, int(1), this.left);
      mine.code.set(gone);
    });
  }
  #running = [];
  running(i) { return this.#running[i] ??= global(this.#room(4)); }

  build() {
    const tops = (this.project.blocks.blocks?.blocks ?? []).filter(b => !isOff(b)), starts = tops.filter(b => b.type === "ev3_start");
    for (const b of tops) if (b.type === "ev3_define") {
      if (this.own.has(b.fields.NAME)) this.warnings.push(new BlockProblem(b.id, "twice", b.fields.NAME));
      else this.own.set(b.fields.NAME, b);
    }
    if (!starts.length) throw new BlockProblem(null, "noStart");
    const drive = this.project.drive.map(m => MOTORS.indexOf(m)), all = starts.flatMap(s => [...everyBlock(s)]).concat([...this.own.values()].flatMap(s => [...everyBlock(s)]));
    this.#threads = starts.map(() => new Thread(this));
    const first = this.#threads[0].code;
    first.op(OP.TIMER_READ, this.clock);
    for (const speed of [this.driveSpeed, ...this.#speeds]) first.op(OP.MOVEF_F, float(50), speed);
    this.setDrive(first, ...drive);
    first.op(OP.OUTPUT_CLR_COUNT, LAYER, int(15));
    if (all.some(b => ["ev3_text", "ev3_show", "ev3_clear"].includes(b.type))) {
      first.op(OP.UI_DRAW, int(SUB.UI_DRAW.TOPLINE), int(0));
      first.op(OP.UI_DRAW, int(SUB.UI_DRAW.FILLWINDOW), int(0), int(0), int(0));
      first.op(OP.UI_DRAW, int(SUB.UI_DRAW.SELECT_FONT), int(0));
      first.op(OP.UI_DRAW, int(SUB.UI_DRAW.UPDATE));
    }
    // each gyro sensor begins with 0, wherever it points
    for (const port of new Set(all.filter(b => b.type === "ev3_angle").map(b => b.fields.PORT))) first.op(OP.INPUT_DEVICE, int(SUB.INPUT_DEVICE.READY_SI), LAYER, int(SENSORS.indexOf(port)), int(0), int(0), int(1), this.gyro(port));
    first.op(OP.MOVE32_32, int(starts.length), this.left);
    starts.forEach((_, i) => first.op(OP.MOVE8_8, int(1), this.running(i)));
    for (let i = 1; i < starts.length; i++) first.op(OP.OBJECT_START, int(i + 1));
    starts.forEach((s, i) => {
      const t = this.#threads[i], c = t.code, more = c.label();
      t.end = c.label();
      if (s.next?.block) t.stack(s.next.block);
      c.set(t.end);
      c.mark(null);
      c.op(OP.MOVE8_8, int(0), this.running(i));
      c.op(OP.SUB32, this.left, int(1), this.left);
      c.jump(OP.JR_GT32, [this.left, int(0)], more);
      this.stop(c);
      c.set(more);
      c.op(OP.OBJECT_END);
    });
    return { ...link(this.#threads.map(t => t.code), this.#globals), variables: [...this.#variables].map(([id, operand]) => ({ name: this.#names.get(id) ?? id, at: operand[0] & 0x80 ? operand[1] | (operand[2] ?? 0) << 8 : operand[0] & 31 })) };
  }
}

/**
 * `project`: see project.js. Gives { bytes, places: [{ at, id }], variables: [{ name, at }], problems }; `bytes` is null when it cannot run.
 * `problems`: BlockProblem with `error: true` where it is the reason.
 */
export function compile(project) {
  const program = new Program(project);
  try {
    return { ...program.build(), problems: program.warnings };
  } catch (e) {
    if (!(e instanceof BlockProblem)) throw e;
    return { bytes: null, places: [], variables: [], problems: [Object.assign(e, { error: true }), ...program.warnings] };
  }
}
