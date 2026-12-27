import org.openpatch.scratch.*;

public class Bee extends Sprite {
  private Meadow meadow;

  public Bee(Meadow meadow) {
    this.meadow = meadow;
    this.addCostume("bee", "bee");
    this.setPosition(Math.random() * 400 - 200, Math.random() * 200 - 50);
    this.setDirection(Math.random() * 360);
  }

  @Override
  public void run() {
    this.move(2);
    this.ifOnEdgeBounce();
  }

  @Override
  public void whenClicked() {
    this.meadow.addPoint();
    this.goToRandomPosition();
  }
}
