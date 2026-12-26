// Every run paints other mountains. Try other numbers!
const LAYERS = 5;

function setup() {
  createCanvas(480, 360);
  noStroke();
  paintSky();
  for (let i = 1; i <= LAYERS; i++) paintMountains(i);
}

function paintSky() {
  const top = color(255, 190, 120);
  const bottom = color(255, 235, 200);
  for (let y = 0; y < height; y++) {
    stroke(lerpColor(top, bottom, y / height));
    line(0, y, width, y);
  }
  noStroke();
  fill(255, 250, 230);
  circle(random(80, width - 80), random(60, 120), 70);
}

function paintMountains(layer) {
  // the farther away, the paler
  fill(lerpColor(color(235, 170, 140), color(50, 40, 80), layer / LAYERS));
  const ground = map(layer, 1, LAYERS, 150, height - 40);
  beginShape();
  vertex(0, height);
  for (let x = 0; x <= width; x += 4) {
    vertex(x, ground - 110 * noise(x / 90, layer * 10) + 40);
  }
  vertex(width, height);
  endShape(CLOSE);
}
