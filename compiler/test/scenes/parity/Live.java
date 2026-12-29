package parity;

import org.openpatch.scratch.*;
import org.openpatch.scratch.internal.Game;
import org.openpatch.scratch.internal.render.Renderer;
import org.openpatch.scratch.internal.window.KeyBridge;
import org.openpatch.scratch.ui.*;

/** A program which writes down every input event it gets; the page feeds it real browser events. */
public class Live {
  static final StringBuilder log = new StringBuilder();
  static HeadlessGame game;
  static Renderer renderer;

  static void note(String s) {
    log.append(s).append('\n');
  }

  static class Player extends Sprite {
    Player() {
      this.addCostume("alienGreen_stand");
      this.setPosition(-150, 0);
    }

    @Override
    public void run() {
      if (this.isKeyPressed(KeyCode.RIGHT)) {
        this.changeX(3);
      }
    }

    @Override
    public void whenKeyPressed(KeyCode key) {
      note("key pressed " + key);
    }

    @Override
    public void whenKeyReleased(KeyCode key) {
      note("key released " + key);
    }

    @Override
    public void whenClicked() {
      note("sprite clicked");
    }
  }

  static class World extends Stage {
    @Override
    public void whenMouseClicked(MouseCode button) {
      note("mouse clicked " + button + " at " + Math.round(this.getMouseX()) + "," + Math.round(this.getMouseY()));
    }

    @Override
    public void whenMouseWheelMoved(double steps) {
      note("wheel " + (steps > 0 ? "down" : "up"));
    }
  }

  public static void setup() {
    game = new HeadlessGame(480, 360);
    World world = new World();
    game.setStage(world);
    world.add(new Player());
    Button button = new Button("Go") {
      @Override
      public void whenPressed() {
        note("button pressed");
      }
    };
    button.setPosition(0, 120);
    world.add(button);
    TextField field = new TextField("Name") {
      @Override
      public void whenChanged(String text) {
        note("text " + text);
      }
    };
    field.setPosition(0, -120);
    world.add(field);
    renderer = new Renderer(false, false, 0);
  }

  public static void key(int code, String name, boolean down) {
    KeyCode key = KeyBridge.map(code, name);
    if (key == null) {
      return;
    }
    if (down) {
      game.pressKey(key);
    } else {
      game.releaseKey(key);
    }
  }

  public static void typed(int codePoint) {
    game.typeText(Character.toString(codePoint));
  }

  public static void move(double x, double y) {
    game.moveMouse(x - 240, 180 - y);
  }

  public static void button(int button, boolean down) {
    MouseCode code = button == 0 ? MouseCode.LEFT : MouseCode.RIGHT;
    if (down) {
      game.pressMouse(code);
    } else {
      game.releaseMouse(code);
    }
  }

  public static void wheel(double steps) {
    game.turnMouseWheel(steps);
  }

  public static void frame() {
    game.runTicks(1);
    renderer.render(Game.current().drawList(), 480, 360);
  }

  public static String text() {
    return log.toString();
  }
}
