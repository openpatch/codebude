import org.openpatch.scratch.*;

public class Slime extends Sprite {
  public Slime() {
    this.addCostume("slime", "slimeGreen");
    this.setY(-120);
  }

  @Override
  public void run() {
    if (this.isKeyPressed(KeyCode.RIGHT)) {
      this.changeX(5);
    }
    if (this.isKeyPressed(KeyCode.LEFT)) {
      this.changeX(-5);
    }
    if (this.isTouchingSprite(Bee.class)) {
      this.say("Ouch!");
    } else {
      this.say("");
    }
  }
}
