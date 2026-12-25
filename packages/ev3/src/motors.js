// The four motors of a simulated EV3: they need time to reach their speed, and stop where they should.

/** Degrees per second at 100 %. */
const FAST = { large: 1020, medium: 1500 };
/** Seconds from standing to full speed. */
const START = 0.25;

export class Motors {
  #all;

  /** `types()`: "large", "medium" or undefined for A to D. */
  constructor(types) {
    this.types = types;
    this.#all = Array.from({ length: 4 }, () => ({ angle: 0, zero: 0, begin: 0, v: 0, wanted: 0, task: null, isHeld: false }));
  }
  #each(nos, use) { this.#all.forEach((m, i) => nos >> i & 1 && use(m, i)); }
  #free(m) {
    // two motors that turn together are left together
    const task = m.task;
    m.task = null;
    m.isHeld = false;
    if (task?.other?.task?.other === m) task.other.task = null;
  }
  speed(nos, v) { this.#each(nos, m => { m.wanted = Math.max(-100, Math.min(100, v)); }); }
  start(nos) {
    this.#each(nos, m => {
      this.#free(m);
      m.begin = m.angle;
      m.task = { speed: () => m.wanted };
    });
  }
  stop(nos, brake) {
    this.#each(nos, m => {
      this.#free(m);
      m.isHeld = !!brake;
      if (brake) m.v = 0;
    });
  }
  /** A number of degrees. */
  turn(nos, v, degrees, brake) {
    this.#each(nos, m => {
      this.#free(m);
      m.begin = m.angle;
      m.task = { speed: v, goal: m.angle + Math.sign(v) * degrees, brake };
    });
  }
  time(nos, v, ms, brake) {
    this.#each(nos, m => {
      this.#free(m);
      m.begin = m.angle;
      m.task = { speed: v, left: ms / 1000, brake };
    });
  }
  /** Two motors in a fixed ratio: `turn` from -200 to 200, positive when the motor with the lower port is the faster one. `amount` 0: for ever. */
  together(nos, v, turn, amount, isTime, brake) {
    const pair = this.#all.filter((_, i) => nos >> i & 1).slice(0, 2);
    if (pair.length < 2) return;
    for (const m of pair) {
      this.#free(m);
      m.begin = m.angle;
    }
    const [lead, follow] = turn < 0 ? [pair[1], pair[0]] : pair, ratio = (100 - Math.abs(turn)) / 100;
    lead.task = { speed: v, goal: !isTime && amount ? lead.angle + Math.sign(v) * amount : undefined, left: isTime && amount ? amount / 1000 : undefined, brake, other: follow };
    follow.task = { follows: lead, ratio, from: follow.angle, leadFrom: lead.angle, other: lead };
  }
  isBusy(nos) { return this.#all.some((m, i) => nos >> i & 1 && m.task && [m.task, m.task.follows?.task].some(t => t?.goal !== undefined || t?.left !== undefined)); }
  reset(nos) { this.#each(nos, m => { m.zero = m.angle; }); }
  count(i) { return this.#all[i].angle - this.#all[i].zero; }
  read(i) { return { speed: this.#all[i].v / this.#fast(i) * 100, degrees: this.#all[i].angle - this.#all[i].begin }; }
  angle(i) { return this.#all[i].angle; }
  #fast(i) { return FAST[this.types()[i]] ?? FAST.large; }
  /** The program has ended. */
  release() { this.stop(15, 0); }

  /** `dt`: seconds. `blocked`: motors whose wheels cannot turn. */
  step(dt) {
    const types = this.types();
    this.#all.forEach((m, i) => {
      if (m.task?.follows) return;
      const fast = this.#fast(i), most = fast / START * dt, t = m.task;
      let wanted = 0;
      if (t && types[i]) {
        wanted = Math.max(-100, Math.min(100, typeof t.speed === "function" ? t.speed() : t.speed)) / 100 * fast;
        if (t.goal !== undefined) {
          const left = t.goal - m.angle, limit = Math.sqrt(2 * fast / START * Math.abs(left)) + 8;
          wanted = Math.sign(wanted) * Math.min(Math.abs(wanted), limit);
        }
      }
      m.v += Math.max(-most, Math.min(most, wanted - m.v));
      if (m.isHeld) m.v = 0;
      m.angle += m.v * dt;
      if (!t) return;
      const isThere = t.goal !== undefined && (t.goal - m.angle) * Math.sign(typeof t.speed === "function" ? 1 : t.speed) <= 0;
      if (isThere) m.angle = t.goal;
      if (t.left !== undefined) t.left -= dt;
      if (isThere || t.left !== undefined && t.left <= 1e-9) {
        const other = t.other;
        if (other?.task?.follows === m) this.#follow(other);
        for (const one of [m, other]) if (one) {
          one.task = null;
          one.isHeld = !!t.brake;
          if (t.brake) one.v = 0;
        }
      }
    });
    for (const m of this.#all) if (m.task?.follows) this.#follow(m, dt);
  }
  #follow(m, dt) {
    const t = m.task, next = t.from + (t.follows.angle - t.leadFrom) * t.ratio;
    if (dt) m.v = (next - m.angle) / dt;
    m.angle = next;
  }
}
