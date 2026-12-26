// Sound for a program: PCM buffers, and sources that play them.
// Ogg files are decoded by the browser, in the background.

/** Browsers allow only a few of these: one for the page. */
let context = null;
const decoded = new WeakMap();

function toAudioBuffer(bytes, channels, bits, rate) {
  const frames = bytes.length / channels / (bits / 8) | 0;
  const buffer = new AudioBuffer({ numberOfChannels: channels, length: Math.max(1, frames), sampleRate: rate });
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let c = 0; c < channels; c++) {
    const out = buffer.getChannelData(c);
    for (let i = 0; i < frames; i++) {
      const k = i * channels + c;
      out[i] = bits === 8 ? (v.getUint8(k) - 128) / 128 : v.getInt16(k * 2, true) / 32768;
    }
  }
  return buffer;
}

export function sound(prefix, natives, isSilent = false) {
  // handles are positions in these lists; 0 means none
  let buffers = [null], sources = [null];

  function begin(source) {
    const buffer = buffers[source.buffer];
    if (!buffer?.data || !source.on) return;
    const late = (performance.now() - source.at) / 1000;
    if (!source.loop && late >= buffer.seconds) return;
    source.node = context.createBufferSource();
    source.node.buffer = buffer.data;
    source.node.loop = source.loop;
    source.node.connect(source.gain);
    source.node.start(0, late < 0.05 ? 0 : late % buffer.data.duration);
    api.started++;
  }

  function end(source) {
    source.on = false;
    if (!source.node) return;
    source.node.stop();
    source.node.disconnect();
    source.node = null;
  }

  const audio = {
    open() {
      if (isSilent) return false;
      try {
        context ??= new AudioContext();
        context.resume();
        return true;
      } catch {
        return false;
      }
    },
    buffer(bytes, channels, bits, rate) {
      const buffer = { data: null, seconds: bytes.length / channels / (bits / 8) / rate };
      buffers.push(buffer);
      const file = bytes.ogg;
      if (file) {
        let data = decoded.get(file);
        if (!data) decoded.set(file, data = context.decodeAudioData(file.slice().buffer));
        data.then(d => {
          buffer.data = d;
          for (const s of sources) if (s?.on && !s.node && buffers[s.buffer] === buffer) begin(s);
        }, () => console.warn("The browser cannot play this sound."));
      } else buffer.data = toAudioBuffer(bytes, channels, bits, rate);
      return buffers.length - 1;
    },
    freeBuffer(id) { buffers[id] = null; },
    source() {
      const gain = context.createGain();
      gain.connect(context.destination);
      sources.push({ gain, on: false, node: null });
      return sources.length - 1;
    },
    freeSource(id) {
      end(sources[id]);
      sources[id].gain.disconnect();
      sources[id] = null;
    },
    start(id, buffer, gain, loop) {
      const source = sources[id];
      end(source);
      Object.assign(source, { buffer, loop, on: true, at: performance.now() });
      source.gain.gain.value = gain;
      begin(source);
    },
    end(id) { end(sources[id]); },
    playing(id) {
      const source = sources[id];
      return source.on && (source.loop || performance.now() - source.at < (buffers[source.buffer]?.seconds ?? 0) * 1000);
    },
    gain(id, value) { sources[id].gain.gain.value = value; },
  };
  for (const name in audio) natives[`${prefix}PlayAudio.${name}`] = audio[name];

  /** The library sees silence of the right length; the real samples are in the file it came from. */
  natives[`${prefix}PlayPlatform.samples`] = (file, length) => {
    const pcm = new Int8Array(length);
    pcm.ogg = file;
    return pcm;
  };

  const api = {
    started: 0,
    unlock: () => { if (context?.state === "suspended") context.resume(); },
    reset() {
      for (const s of sources) if (s) {
        end(s);
        s.gain.disconnect();
      }
      buffers = [null];
      sources = [null];
    },
  };
  return api;
}
