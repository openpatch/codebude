package bench;

import java.util.List;

/** Also asks every update which of the other sprites it touches. */
public class Ball extends Mover {
  static long touches = 0;

  public Ball(int i) {
    super(i);
  }

  public void run() {
    super.run();
    List<Ball> touching = this.getTouchingSprites(Ball.class);
    for (Ball other : touching) {
      if (other.getX() > this.getX()) {
        touches++;
      }
    }
    this.setTransparency(touching.isEmpty() ? 0 : 50);
  }
}
