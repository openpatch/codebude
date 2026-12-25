import org.openpatch.scratch.*;

/** Arrow keys move the slime. Click a bee to catch it. */
public class Main extends Stage {
  static int score = 0;

  public Main() {
    this.setColor(200, 230, 255);
    this.add(new Slime());
    for (int i = 0; i < 5; i++) {
      this.add(new Bee());
    }
  }

  @Override
  public void run() {
    this.display("Score: " + score);
  }

  public static void main(String[] args) {
    Window window = new Window(480, 360);
    window.setStage(new Main());
  }
}

class Slime extends Sprite {
  Slime() {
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

class Bee extends Sprite {
  Bee() {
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
    Main.score++;
    this.goToRandomPosition();
  }
}
