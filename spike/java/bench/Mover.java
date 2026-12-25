package bench;

import org.openpatch.scratch.Sprite;

/** Moves, turns and bounces: what most learner sprites do. */
public class Mover extends Sprite {
  private int speed;
  private int bounces = 0;

  public Mover(int i) {
    this.addCostume("bunny1_stand");
    this.setSize(40);
    this.speed = 1 + i % 4;
    this.setPosition((i * 37) % 800 - 400, (i * 53) % 600 - 300);
    this.setDirection((i * 71) % 360);
  }

  public void run() {
    double before = this.getDirection();
    this.move(this.speed);
    this.ifOnEdgeBounce();
    if (this.getDirection() != before) {
      this.bounces++;
    }
    this.turnRight(1);
  }

  public int getBounces() {
    return this.bounces;
  }
}
