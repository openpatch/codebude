// Files a program can read: from its libraries, and its own.

/** Width, height, and the pixels as ARGB; null if the browser cannot read the picture. */
async function decodeImage(bytes) {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes]), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    const { width, height } = bitmap, context = new OffscreenCanvas(width, height).getContext("2d");
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const data = context.getImageData(0, 0, width, height).data, pixels = new Int32Array(2 + width * height);
    pixels[0] = width;
    pixels[1] = height;
    for (let i = 0, k = 2; i < data.length; i += 4) pixels[k++] = data[i + 3] << 24 | data[i] << 16 | data[i + 1] << 8 | data[i + 2];
    return pixels;
  } catch {
    return null;
  }
}

/** Java programs read files at once, so everything is loaded, and pictures decoded, before they start. */
export async function loadAsset(path, bytes) {
  return { bytes, image: /\.(png|jpe?g|gif|webp|bmp)$/i.test(path) ? await decodeImage(bytes) : null };
}

/** Runs a job for each item, a few at a time. */
export async function each(items, job, atOnce = 12) {
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (next < items.length) await job(items[next++]);
  }));
}

/** Several maps as one. Files next to the program come first, as if it had been started in its folder. */
export class Lookup {
  #maps; #folder; #kind;
  constructor(maps, folder, kind) {
    this.#maps = maps;
    this.#folder = folder ? folder.replace(/\/?$/, "/") : "";
    this.#kind = kind;
  }
  get(path) {
    for (const name of this.#folder ? [this.#folder + path, path] : [path]) {
      for (const map of this.#maps) {
        const found = map.get(name)?.[this.#kind];
        if (found) return found;
      }
    }
    return undefined;
  }
  has(path) {
    return this.get(path) !== undefined;
  }
  * keys() {
    for (const map of this.#maps) yield* map.keys();
  }
}

/** The files a program sees: those it has written, then its own assets, which it cannot change for good. */
export class ProgramFiles {
  #written; #assets; #folder; #removed = new Set();
  constructor(written, assets, folder) {
    this.#written = written;
    this.#assets = new Lookup([assets], folder, "bytes");
    this.#folder = folder ? folder.replace(/\/?$/, "/") : "";
  }
  get(path) {
    return this.#written.get(path) ?? (this.#removed.has(path) ? undefined : this.#assets.get(path));
  }
  has(path) {
    return this.get(path) !== undefined;
  }
  set(path, bytes) {
    this.#written.set(path, bytes);
    return this;
  }
  delete(path) {
    const found = this.has(path);
    this.#written.delete(path);
    this.#removed.add(path);
    return found;
  }
  * keys() {
    const paths = new Set(this.#written.keys());
    for (const path of this.#assets.keys()) paths.add(path.startsWith(this.#folder) ? path.slice(this.#folder.length) : path);
    for (const path of paths) if (this.has(path)) yield path;
  }
}
