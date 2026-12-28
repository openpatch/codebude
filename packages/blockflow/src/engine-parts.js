// The packages of Scratch's engine, whose builds for browsers name their exports in different ways.
import * as audio from "scratch-audio";
import * as render from "@scratch/scratch-render";
import * as storage from "@scratch/scratch-storage";
import * as svg from "@scratch/scratch-svg-renderer";
import * as vm from "@scratch/scratch-vm";

const pick = (from, name) => {
  for (const m of [from, from.default, from.default?.default]) {
    if (typeof m?.[name] === "function") return m[name];
    if (typeof m === "function") return m;
  }
  throw new Error(`Scratch's engine has no ${name}`);
};
export const AudioEngine = pick(audio, "AudioEngine"), RenderWebGL = pick(render, "RenderWebGL"), ScratchStorage = pick(storage, "ScratchStorage"), BitmapAdapter = pick(svg, "BitmapAdapter"), VirtualMachine = pick(vm, "VirtualMachine");
