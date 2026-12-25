export class Star {
  constructor(width) {
    this.width = width;
    this.restart();
  }

  restart() {
    this.x = Math.random() * (this.width - 20) + 10;
    this.y = -10;
    this.speed = 1 + Math.random() * 2;
  }

  move() {
    this.y += this.speed;
  }

  draw(pen) {
    pen.fillStyle = "gold";
    pen.beginPath();
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? 10 : 4;
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      pen.lineTo(this.x + radius * Math.cos(angle), this.y + radius * Math.sin(angle));
    }
    pen.fill();
  }
}
