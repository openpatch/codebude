// Palettes in GIMP's format (.gpl), which most programs for pixel art read and write.

/** { name, columns, colours: [{ rgb: [r, g, b], name }] } */
export function readPalette(text) {
  const p = { name: "", columns: 0, colours: [] };
  for (const line of text.split(/\r?\n/)) {
    const colour = /^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})(?:\s+(.*))?$/.exec(line), field = /^\s*(Name|Columns):\s*(.*)$/i.exec(line);
    if (colour) p.colours.push({ rgb: colour.slice(1, 4).map(n => Math.min(255, Number(n))), name: colour[4]?.trim() ?? "" });
    else if (field) field[1].toLowerCase() === "name" ? p.name = field[2].trim() : p.columns = Math.max(0, Math.min(64, parseInt(field[2]) || 0));
  }
  return p;
}
export const writePalette = p => `GIMP Palette\nName: ${p.name.replace(/\n/g, " ")}\nColumns: ${p.columns}\n#\n${p.colours.map(c => `${c.rgb.map(n => String(n).padStart(3)).join(" ")}\t${(c.name || "Untitled").replace(/\n/g, " ")}\n`).join("")}`;
export const toHex = ([r, g, b]) => "#" + [r, g, b].map(n => Math.round(n).toString(16).padStart(2, "0")).join("");
export const fromHex = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** Hue 0–360, saturation and lightness 0–1. */
export function hsl([r, g, b]) {
  const [x, y, z] = [r / 255, g / 255, b / 255], max = Math.max(x, y, z), min = Math.min(x, y, z), d = max - min, l = (max + min) / 2;
  const h = d === 0 ? 0 : max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), l];
}
/** How bright a colour looks. */
export const brightness = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
