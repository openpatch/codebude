/** Sound for a program: PCM buffers and sources that play them. Ogg files are decoded by the browser, in the background. */
export function sound(prefix, natives) {
  let ctx = null, buffers = [], sources = []; const decoded = new WeakMap();
  const say = (n, f) => { natives[`${prefix}PlayAudio.${n}`] = f; };
  /** The library sees silence of the right length; the real samples are in the file it came from. */
  natives[`${prefix}PlayPlatform.samples`] = (file, bytes) => { const pcm = new Int8Array(bytes); pcm.ogg = file; return pcm; };
  function pcm(b, channels, bits, rate) {
    const n = b.length / channels / (bits / 8) | 0, r = new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, n), sampleRate: rate }), v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let c = 0; c < channels; c++) { const out = r.getChannelData(c); for (let i = 0; i < n; i++) out[i] = bits === 8 ? (v.getUint8(i * channels + c) - 128) / 128 : v.getInt16((i * channels + c) * 2, true) / 32768; } return r;
  }
  function begin(s) {
    const b = buffers[s.buffer]; if (!b?.data || !s.on) return; const late = (performance.now() - s.at) / 1000; if (!s.loop && late >= b.seconds) return;
    s.node = ctx.createBufferSource(); s.node.buffer = b.data; s.node.loop = s.loop; s.node.connect(s.gain); s.node.start(0, late < 0.05 ? 0 : late % b.data.duration); api.started++;
  }
  function end(s) { s.on = false; if (s.node) { try { s.node.stop(); } catch { } s.node.disconnect(); s.node = null; } }
  say("open", () => { try { ctx ??= new AudioContext(); ctx.resume(); return true; } catch { return false; } });
  say("buffer", (b, channels, bits, rate) => {
    const e = { data: null, seconds: b.length / channels / (bits / 8) / rate }, id = buffers.push(e); if (!b.ogg) { e.data = pcm(b, channels, bits, rate); return id; }
    let p = decoded.get(b.ogg); if (!p) decoded.set(b.ogg, p = ctx.decodeAudioData(b.ogg.slice().buffer));
    p.then(d => { e.data = d; for (const s of sources) if (s?.on && !s.node && buffers[s.buffer] === e) begin(s); }, () => console.warn("The browser cannot play this sound.")); return id;
  });
  say("freeBuffer", i => { buffers[i] = null; });
  say("source", () => { const gain = ctx.createGain(); gain.connect(ctx.destination); return sources.push({ gain, on: false, node: null }); });
  say("freeSource", i => { end(sources[i]); sources[i].gain.disconnect(); sources[i] = null; });
  say("start", (i, buffer, gain, loop) => { const s = sources[i]; end(s); Object.assign(s, { buffer, loop, on: true, at: performance.now() }); s.gain.gain.value = gain; begin(s); });
  say("end", i => end(sources[i]));
  say("playing", i => { const s = sources[i]; return s.on && (s.loop || performance.now() - s.at < (buffers[s.buffer]?.seconds ?? 0) * 1000); });
  say("gain", (i, g) => { sources[i].gain.gain.value = g; });
  const reset = () => { for (const s of sources) if (s) { end(s); s.gain.disconnect(); } buffers = [null]; sources = [null]; }; reset();
  // handles are positions in the lists; 0 means none
  for (const n of ["buffer", "source"]) { const f = natives[`${prefix}PlayAudio.${n}`]; say(n, (...a) => f(...a) - 1); }
  const api = { reset, started: 0, unlock: () => ctx?.resume(), pause: on => ctx && (on ? ctx.suspend() : ctx.resume()) }; return api;
}
