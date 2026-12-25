// The places a simulated robot drives in. Centimetres; angles in degrees, clockwise from the right. `floor`: what lies on the ground, the last one on top.
// Colours as the EV3 names them; `edge`: beside it there is nothing, the robot would fall.
const oval = Array.from({ length: 73 }, (_, i) => {
  const a = i * Math.PI / 36, r = 1 + 0.14 * Math.cos(3 * a);
  return [70 + 50 * r * Math.cos(a), 45 + 30 * r * Math.sin(a)];
});
export const WORLDS = {
  table: { name: ["Table with a box", "Tisch mit Kiste"], size: [160, 100], edge: true, start: [32, 50, 0], floor: [], walls: [], boxes: [[92, 50, 14, 24]] },
  line: { name: ["Follow the line", "Linie folgen"], size: [140, 90], start: [70, 79.5, 180], floor: [{ line: oval, width: 3, colour: "black" }], walls: [], boxes: [] },
  colours: {
    name: ["Coloured fields", "Farbfelder"], size: [160, 90], start: [16, 45, 0], walls: [], boxes: [],
    floor: [["blue", 40], ["green", 64], ["yellow", 88], ["red", 112], ["black", 140]].map(([colour, x]) => ({ rect: [x, 10, 12, 70], colour })),
  },
  maze: {
    name: ["Maze", "Labyrinth"], size: [160, 110], start: [16, 18, 0], floor: [{ rect: [130, 80, 30, 30], colour: "green" }], boxes: [],
    walls: [[0, 36, 120, 3], [40, 73, 120, 3]],
  },
  empty: { name: ["Empty floor", "Leere Fläche"], size: [160, 100], start: [80, 50, 270], floor: [], walls: [], boxes: [] },
};
/** How each colour looks on the ground: number for the sensor, reflected light in %, colour on the screen. */
export const PAINT = {
  none: [0, 0, "transparent"], black: [1, 6, "#1b1b1b"], blue: [2, 14, "#1f6fc4"], green: [3, 17, "#2c9a4b"], yellow: [4, 68, "#f7cf2d"], red: [5, 62, "#d8382e"], white: [6, 84, "#fbfbf8"], brown: [7, 22, "#8a5a33"],
};
