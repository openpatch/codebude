// Click on the bubbles before they are gone.
let bubbles = [];
let points = 0;

function setup() {
  createCanvas(480, 360);
  textFont("sans-serif");
}

function draw() {
  background(225, 240, 255);
  if (frameCount % 30 === 0) bubbles.push(new Bubble());

  for (const bubble of bubbles) {
    bubble.move();
    bubble.show();
  }
  bubbles = bubbles.filter(bubble => bubble.y > -50);

  noStroke();
  fill(40);
  textSize(20);
  text("Points: " + points, 12, 28);
}

function mousePressed() {
  const left = bubbles.filter(bubble => !bubble.isHit(mouseX, mouseY));
  points += bubbles.length - left.length;
  bubbles = left;
}
