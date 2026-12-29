// node playground/assembler-machine-test.mjs: the assembler and the machine of the mini PC, without a browser.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { CONSTANTS, NAMES, assemble } from "../packages/assembler/src/assemble.js";
import { gameBoy, needsInput } from "../packages/assembler/src/gameboy.js";
import { CELLS, Fault, Machine, PORTS, SCREEN, commandOf, signed } from "../packages/assembler/src/machine.js";
import { about, say } from "../packages/assembler/src/texts.js";

/** Runs a program to its end. `input`: numbers; `keys(step)`: what KEY gives. */
function run(text, { input = [], limit = 200000, ports = {} } = {}) {
  const program = assemble(text), out = [];
  assert.deepEqual(program.problems, []);
  let time = 0;
  const m = new Machine(program.cells, { key: () => 0, random: () => 7, time: () => time++ & 0xffff, input: () => input.shift() ?? null, print: n => out.push(n), char: c => out.push(String.fromCharCode(c)), ...ports });
  for (let i = 0; !m.isOver; i++) {
    assert.ok(i < limit, "it never ends");
    if (!m.step()) break;
  }
  return { m, out, program, at: name => signed(m.memory[program.names.get(name).address]) };
}
const example = id => fs.readFileSync(new URL(`../platform/server/src/web/examples/assembler-${id}/main.asm`, import.meta.url), "utf8");
const wrong = text => assemble(text).problems.map(p => [p.code, p.line, text.slice(p.from, p.to), p.insert]);

test("the first seven commands have the numbers they have in the Hyperbook", () => {
  assert.deepEqual(assemble("HALT\nLOAD 5\nADD 6\nSUB 7\nSTORE 8\nJUMP 9\nJZERO 10").cells, [0, 0x1005, 0x2006, 0x3007, 0x4008, 0x5009, 0x600a]);
  // its programs run when their commands are translated: three tickets, rest for a note of 20
  assert.equal(run("LOAD 11\nSUB 12\nSUB 12\nSUB 12\nSTORE 15\nHALT\n0\n0\n0\n0\n0\n20\n5\n3\n1\n0").m.memory[15], 5);
});
test("every command can be written, and read again", () => {
  const text = "HALT\nLOAD 1\nADD 2\nSUB 3\nSTORE 4\nJUMP 5\nJZERO 6\nJNEG 7\nLOAD #8\nLOAD [9]\nSTORE [10]\nCALL 11\nRET\nAND 12\nSHL 13\nSHR 14", { cells, problems } = assemble(text.toLowerCase());
  assert.deepEqual(problems, []);
  assert.deepEqual(cells.map(c => c >> 12), [...Array(16).keys()]);
  assert.equal(cells.map(commandOf).join("\n"), text);
});
test("names, numbers, letters and text", () => {
  const { cells, names, problems, lines } = assemble("a: b: LOAD c ; comment: \"x\nc: 1, -2, 0b101, 0xff, 'A', ';', SCREEN+3, c - 1\n\nzähler:\n  \"a;b\", 0 ; end");
  assert.deepEqual(problems, []);
  assert.deepEqual(cells, [0x1001, 1, 0xfffe, 5, 255, 65, 59, SCREEN + 3, 0, 97, 59, 98, 0]);
  assert.deepEqual([names.get("b").address, names.get("zähler").address, names.get("c").isData, names.get("a").isData, names.get("zähler").isData], [0, 9, true, false, true]);
  assert.equal(lines[9], 5);
});
test("arithmetic with 16 bits", () => {
  const calc = (first, command, n = 0) => signed(run(`LOAD a\n${command}\nHALT\na: ${first}\nn: ${n}`).m.accumulator);
  assert.equal(calc(32767, "ADD n", 1), -32768);
  assert.equal(calc(0, "SUB n", 1), -1);
  assert.equal(calc(0b1100, "AND n", 0b1010), 0b1000);
  assert.equal(calc(3, "SHL 5"), 96);
  assert.equal(calc(-1, "SHR 15"), 1);
});
test("jumps, addresses in cells and subprograms", () => {
  assert.equal(run("LOAD a\nJNEG yes\nHALT\nyes: LOAD #1\nHALT\na: -1").m.accumulator, 1);
  assert.equal(run("LOAD [p]\nADD [p]\np: q\nq: 7".replace("ADD [p]", "STORE [r]\nHALT\nr: 100")).m.memory[100], 7);
  const { m, at } = run("CALL twice\nCALL twice\nHALT\ntwice: CALL once\nCALL once\nRET\nonce: LOAD n\nADD one\nSTORE n\nRET\nn: 0\none: 1");
  assert.deepEqual([at("n"), m.stack, m.calls.length], [4, CELLS, 0]);
});
test("one phase after the other", () => {
  const m = new Machine(assemble("LOAD 2\nHALT\n9").cells, {});
  assert.deepEqual([m.advance(), m.instruction, m.counter, m.accumulator, m.phase], [true, 0x1002, 1, 0, 1]);
  assert.deepEqual([m.advance(), m.accumulator, m.phase], [true, 0, 2]);
  assert.deepEqual([m.advance(), m.accumulator, m.phase, m.touched], [true, 9, 0, { address: 2, isWritten: false }]);
});
test("devices", () => {
  assert.deepEqual(run("LOAD INPUT\nADD INPUT\nSTORE PRINT\nLOAD #'!'\nSTORE CHAR\nHALT", { input: [40, 2] }).out, [42, "!"]);
  const { m } = run("LOAD INPUT\nHALT");
  assert.deepEqual([m.isOver, m.phase, m.accumulator], [false, 2, 0], "it waits, and nothing has changed");
  assert.equal(run("LOAD KEY\nSUB k\nHALT\nk: LEFT", { ports: { key: () => 37 } }).m.accumulator, 0);
});
test("what the machine cannot do", () => {
  const fault = (text, code) => assert.throws(() => run(text), e => e instanceof Fault && e.code === code && say(e, true)[0] !== say(e, false)[0]);
  fault("RET", "noCall");
  fault("a: CALL a", "tooDeep");
  fault("LOAD [a]\na: 5000", "noCell");
  fault("LOAD [a]\na: -1", "noCell");
  fault("LOAD a\nSTORE 4095\nJUMP 4095\na: 0x1000", "noCell");
});
test("mistakes are found, with what could have been meant", () => {
  assert.deepEqual(wrong("LAOD 5"), [["noCommand", 1, "LAOD", "LOAD"]]);
  assert.deepEqual(wrong("HALTT"), [["noCommand", 1, "HALTT", "HALT"]]);
  assert.deepEqual(wrong("HALT\n  SPRINGE BEI NULL 8"), [["noCommand", 2, "SPRINGE BEI NULL", "JZERO"]]);
  assert.deepEqual(wrong("STOPP"), [["noCommand", 1, "STOPP", "HALT"]]);
  assert.deepEqual(wrong("loop: JUMP lop"), [["noName", 1, "lop", "loop"]]);
  assert.deepEqual(wrong("ADD #1"), [["noNumberHere", 1, "#1", null]]);
  assert.deepEqual(wrong("ADD [1]"), [["noAddressHere", 1, "[1]", null]]);
  assert.deepEqual(wrong("LOAD [1"), [["openBracket", 1, "[1", null]]);
  assert.deepEqual(wrong("LOAD"), [["missingOperand", 1, "LOAD", null]]);
  assert.deepEqual(wrong("HALT 1"), [["noOperand", 1, "1", null]]);
  assert.deepEqual(wrong("LOAD #5000\nLOAD 4096\nSHL 16\n70000\n1,,2\nLOAD 1 2").map(w => w[0]), ["badNumber", "badCell", "badShift", "badData", "missingValue", "noValue"]);
  assert.deepEqual(wrong("a: 1\na: 2\nRED: 3\nload: 4").map(w => w.slice(0, 3)), [["twice", 2, "a"], ["reserved", 3, "RED"], ["reserved", 4, "load"]]);
  assert.deepEqual(wrong("0\n".repeat(2049)).map(w => w.slice(0, 2)), [["tooLong", 2049]]);
  for (const text of ["LOAD #5000", "x y", "\"abc", "'", "LOAD []", "LOAD #", ":", "a b: 1", "1 2", "LOAD a+", "+"]) {
    const { problems } = assemble(text);
    assert.ok(problems.length, text);
    for (const p of problems) for (const german of [true, false]) assert.ok(say(p, german).every(t => t && !/undefined|null/.test(t)), text);
  }
});
test("everything has a description in both languages", () => {
  for (const name of [...NAMES, ...CONSTANTS.keys()]) for (const german of [true, false]) assert.ok(about(name, german), name);
});
test("the editor and the assembler know the same names", () => {
  const text = fs.readFileSync(new URL("../packages/ide/src/assembler-language.js", import.meta.url), "utf8"), words = name => new RegExp(`${name} = "([^"]+)"`).exec(text)[1].split("|").sort();
  assert.deepEqual(words("COMMANDS"), [...NAMES].sort());
  assert.deepEqual(words("CONSTANTS"), [...CONSTANTS.keys()].sort());
});
test("the examples", () => {
  assert.equal(run(example("empty")).m.memory[SCREEN + 528], 2);
  assert.deepEqual(run(example("cinema"), { input: [6] }).out, [30]);
  assert.deepEqual(run(example("cinema"), { input: [0] }).out, [0]);
  const line = run(example("line")).m.memory;
  assert.ok(line.subarray(SCREEN, SCREEN + 32).every(v => v === 2) && line.subarray(SCREEN + 32, PORTS.KEY).every(v => v === 0));
  assert.ok(run(example("pattern")).m.memory.subarray(SCREEN, PORTS.KEY).every((v, i) => v === (i % 32 + (i >> 5)) % 16));
});
/** Runs a game until `job(memory, step)` ends it; `job` gives the key. */
function play(id, random, job, limit = 400000) {
  const program = assemble(example(id)), out = [];
  let time = 0, key = 0;
  assert.deepEqual(program.problems, []);
  const m = new Machine(program.cells, { key: () => key, random, time: () => (time += 7) & 0xffff, print: n => out.push(n) }), dots = colour => [...m.memory.subarray(SCREEN, PORTS.KEY)].flatMap((v, i) => v === colour ? [i] : []);
  for (let i = 0; i < limit && !m.isOver; i++) {
    m.step();
    key = job(dots, i, out) ?? key;
  }
  return { m, out, dots };
}
test("the dot moves, and comes back at the other side", () => {
  const seen = new Set();
  play("dot", () => 0, dots => {
    const now = dots(5);
    assert.ok(now.length < 2);
    for (const at of now) seen.add(at);
    return 37;
  }, 9000);
  assert.deepEqual([...seen].slice(0, 18).map(at => [at % 32, at >> 5]), Array.from({ length: 18 }, (_, i) => [(48 - i) % 32, 16]));
});
test("the snake eats, grows, turns and hits the wall", () => {
  // two apples on its way, then one that it does not reach
  const spots = [522, 525, 100], { m, out, dots } = play("snake", () => spots.shift() ?? 200, () => 0);
  assert.ok(m.isOver);
  assert.deepEqual(out, [2]);
  assert.equal(dots(3).length, 3);
  assert.equal(dots(11).length, 124);
  // backwards is no turn; down ends at the lower wall
  assert.deepEqual(play("snake", () => 100, () => 37).out, [0]);
  assert.equal(play("snake", () => 100, () => 40).dots(3)[0] >> 5, 30);
});
test("a file for the Game Boy", () => {
  const { cells } = assemble(example("snake")), rom = gameBoy(cells, "Übung 1: Snake!"), sum = (from, to) => rom.slice(from, to).reduce((all, b) => all + b, 0);
  assert.equal(rom.length, 32768);
  // what a Game Boy checks: the sum of the header; and emulators: that of everything else
  assert.equal(rom[0x14d], -sum(0x134, 0x14d) - 25 & 0xff);
  assert.equal(rom[0x14e] << 8 | rom[0x14f], sum(0, 0x14e) + sum(0x150) & 0xffff);
  assert.equal(String.fromCharCode(...rom.slice(0x134, 0x143)).replace(/\0+$/, ""), "UBUNG 1 SNAKE");
  assert.deepEqual([...new Uint16Array(rom.buffer, 0x4000, cells.length + 1)], [cells.length, ...cells]);
  // the longest program does not reach the messages
  assert.equal(String.fromCharCode(...gameBoy(new Array(SCREEN).fill(0xffff), "").slice(0x5800, 0x580c)), "No such cell");
  assert.deepEqual(["cinema", "snake"].map(id => needsInput(assemble(example(id)))), [true, false]);
  assert.ok(needsInput(assemble("LOAD 3075")) && needsInput(assemble("LOAD [p]\nHALT\np: INPUT")));
});
