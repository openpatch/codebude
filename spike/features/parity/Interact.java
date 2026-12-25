package parity;

import org.openpatch.scratch.*;
import org.openpatch.scratch.actions.*;
import org.openpatch.scratch.tiled.TiledMap;
import org.openpatch.scratch.ui.*;

/** Input and logic of the extensions, as text: run on the JVM and in JavaScript. */
public class Interact {
  static final StringBuilder log = new StringBuilder();

  static class Hero extends Sprite implements ActionListener {
    Hero() {
      this.addCostume("alienGreen_stand");
    }

    @Override
    public void run() {
      this.changeX(5 * Actions.getAxis("left", "right"));
    }

    @Override
    public void whenActionPressed(String action) {
      log.append("pressed ").append(action).append('\n');
    }

    @Override
    public void whenActionReleased(String action) {
      log.append("released ").append(action).append('\n');
    }
  }

  static void click(HeadlessGame game, double x, double y) {
    game.moveMouse(x, y);
    game.runTicks(2);
    game.pressMouse(MouseCode.LEFT);
    game.runTicks(2);
    game.releaseMouse(MouseCode.LEFT);
    game.runTicks(2);
  }

  public static String run() {
    log.setLength(0);
    HeadlessGame game = new HeadlessGame(480, 360);
    Stage stage = new Stage();
    game.setStage(stage);
    Actions.bind("left", KeyCode.LEFT, KeyCode.A);
    Actions.bind("right", KeyCode.RIGHT, KeyCode.D);
    Actions.bind("jump", KeyCode.SPACE);
    Hero hero = new Hero();
    stage.add(hero);
    game.pressKey(KeyCode.D);
    game.runTicks(10);
    game.releaseKey(KeyCode.D);
    game.pressKey(KeyCode.SPACE);
    game.runTicks(5);
    game.releaseKey(KeyCode.SPACE);
    game.runTicks(2);
    log.append("hero x ").append(hero.getX()).append(", jump is ").append(Actions.getBindingName("jump")).append('\n');

    Button button = new Button("Go") {
      @Override
      public void whenPressed() {
        log.append("button pressed\n");
      }
    };
    button.setPosition(0, 100);
    Toggle toggle = new Toggle("Sound", false) {
      @Override
      public void whenChanged(boolean on) {
        log.append("toggle ").append(on).append('\n');
      }
    };
    toggle.setPosition(0, 0);
    TextField field = new TextField("Name") {
      @Override
      public void whenChanged(String text) {
        log.append("text ").append(text).append('\n');
      }

      @Override
      public void whenSubmitted(String text) {
        log.append("submitted ").append(text).append('\n');
      }
    };
    field.setPosition(0, -100);
    stage.add(button);
    stage.add(toggle);
    stage.add(field);
    game.runTicks(2);
    click(game, 0, 100);
    click(game, 0, 0);
    click(game, 0, -100);
    game.typeText("Ada");
    game.runTicks(2);
    game.pressKey(KeyCode.ENTER);
    game.runTicks(2);
    game.releaseKey(KeyCode.ENTER);

    TiledMap map = new TiledMap("demos/tiled/Level1.tmx", stage);
    log.append(map.getWidth()).append('x').append(map.getHeight()).append(" tile ").append(map.getTileId("Floor", 3, 3))
        .append(", start ").append(map.getObjectsFromLayer("Start").length).append('\n');

    Stage next = new Stage();
    game.getWindow().transitionToStage(next, 0.5);
    game.runTicks(10);
    log.append("moving on: ").append(game.getStage() == next);
    game.runTicks(40);
    log.append(", there: ").append(game.getStage() == next).append('\n');

    Sprite broken = new Sprite() {
      @Override
      public void run() {
        String s = null;
        s.length();
      }
    };
    next.add(broken);
    try {
      game.runTicks(2);
      log.append("no error\n");
    } catch (NullPointerException e) {
      log.append("NullPointerException reaches the learner\n");
    }
    return log.toString();
  }

  public static void main(String[] args) {
    System.out.print(run());
  }
}
