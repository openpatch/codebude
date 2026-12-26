class Bubble {
  constructor() {
    this.size = random(25, 70);
    this.x = random(this.size, width - this.size);
    this.y = height + this.size;
    this.speed = random(0.8, 2.5);
    this.color = color(random(80, 255), random(80, 255), 255, 150);
  }

  move() {
    this.y -= this.speed;
    this.x += sin(this.y / 25);
  }

  show() {
    stroke(255);
    strokeWeight(2);
    fill(this.color);
    circle(this.x, this.y, this.size);
    noStroke();
    fill(255, 200);
    circle(this.x - this.size / 5, this.y - this.size / 5, this.size / 5);
  }

  isHit(x, y) {
    return dist(x, y, this.x, this.y) < this.size / 2;
  }
}
