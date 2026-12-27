import { Star } from "./star.js";

const canvas = document.querySelector("#game");
const pen = canvas.getContext("2d");

const stars = [];
for (let i = 0; i < 5; i++) {
  stars.push(new Star(canvas.width));
}

const basket = { x: canvas.width / 2, y: canvas.height - 30, width: 80, height: 16 };
let points = 0;
let direction = 0;

document.addEventListener("keydown", event => {
  if (event.key === "ArrowLeft") direction = -1;
  if (event.key === "ArrowRight") direction = 1;
});
document.addEventListener("keyup", () => {
  direction = 0;
});
canvas.addEventListener("pointermove", event => {
  basket.x = (event.offsetX / canvas.clientWidth) * canvas.width;
});

function draw() {
  pen.fillStyle = "midnightblue";
  pen.fillRect(0, 0, canvas.width, canvas.height);

  basket.x += direction * 6;
  pen.fillStyle = "tomato";
  pen.fillRect(basket.x - basket.width / 2, basket.y, basket.width, basket.height);

  for (const star of stars) {
    star.move();
    star.draw(pen);
    const isCaught = Math.abs(star.x - basket.x) < basket.width / 2 && Math.abs(star.y - basket.y) < 12;
    if (isCaught) points++;
    if (isCaught || star.y > canvas.height) star.restart();
  }

  pen.fillStyle = "white";
  pen.font = "20px sans-serif";
  pen.fillText(`Points: ${points}`, 10, 25);

  requestAnimationFrame(draw);
}

draw();
