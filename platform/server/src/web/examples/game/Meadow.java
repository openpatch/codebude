import org.openpatch.scratch.*;

public class Meadow extends Stage {
  private int score = 0;

  public Meadow() {
    this.setColor(200, 230, 255);
    this.add(new Slime());
    for (int i = 0; i < 5; i++) {
      this.add(new Bee(this));
    }
  }

  public void addPoint() {
    this.score++;
  }

  @Override
  public void run() {
    this.display("Score: " + this.score);
  }
}
