import { HOUR, no } from "./checks.js";

/** Slows down whoever tries passwords. A whole school may have one address, so names count, too. */
export class Attempts {
  #failed = new Map();
  #since = Date.now();
  /** Counts at once, before the slow part: otherwise many at the same time would all get through. Whoever was right calls what this returns. */
  start(keys) {
    if (Date.now() - this.#since > HOUR / 6) {
      this.#failed.clear();
      this.#since = Date.now();
    }
    for (const [key, most] of keys) if ((this.#failed.get(key) ?? 0) >= most) no(429, "wait");
    const failed = this.#failed, add = n => { for (const [key] of keys) failed.set(key, Math.max(0, (failed.get(key) ?? 0) + n)); };
    add(1);
    return () => add(-1);
  }
}
