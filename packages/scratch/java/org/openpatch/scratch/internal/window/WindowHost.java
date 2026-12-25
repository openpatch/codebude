package org.openpatch.scratch.internal.window;

import java.util.List;
import org.openpatch.scratch.KeyCode;
import org.openpatch.scratch.MouseCode;
import org.openpatch.scratch.Window;
import org.openpatch.scratch.extension.Extension;
import org.openpatch.scratch.internal.Game;
import org.openpatch.scratch.internal.draw.DrawList;
import org.openpatch.scratch.internal.input.InputEvent;
import org.openpatch.scratch.internal.loop.TickClock;
import org.openpatch.scratch.internal.render.Renderer;

/** Instead of Scratch's window thread: the page calls frame() and draw() for every animation frame. */
public final class WindowHost {

  public record Settings(String title, boolean fullScreen, boolean pixelArt, boolean smoothPixelArt,
      double frameSmoothing, String splashLogo, String assets, List<Extension> extensions) {}

  private static WindowHost current;
  private final Game game;
  private final Settings settings;
  private final TickClock clock = new TickClock();
  private Renderer renderer;
  private double mouseX, mouseY;
  private boolean closed;

  private WindowHost(Game game, Settings settings) {
    this.game = game;
    this.settings = settings;
  }

  public static WindowHost start(Game game, Window window, Settings settings) {
    current = new WindowHost(game, settings);
    game.onExit(window::whenExits);
    return current;
  }

  public void close() {
    this.closed = true;
  }

  public boolean isFullScreen() {
    return false;
  }

  public void setFullScreen(boolean on) {}

  // ---- called by the page

  public static boolean isOpen() {
    return current != null && !current.closed;
  }

  public static int width() {
    return current.game.getWidth();
  }

  public static int height() {
    return current.game.getHeight();
  }

  public static boolean pixelArt() {
    return current.settings.pixelArt();
  }

  public static void frame(double seconds) {
    WindowHost h = current;
    h.clock.setPaused(h.game.isPaused());
    h.clock.setGameSpeed(h.game.getGameSpeed());
    for (int steps = h.game.takeSteps(); steps > 0; steps--) {
      h.clock.step();
    }
    h.game.getExtensions().poll();
    h.game.getExtensions().handOver();
    h.game.runTicks(h.clock.advance(seconds));
  }

  public static void draw(int width, int height, double fps) {
    WindowHost h = current;
    DrawList list = h.game.drawList(); // only once: it hands over the new pen strokes
    if (list == null) {
      return; // no tick yet
    }
    if (h.renderer == null) {
      h.renderer = new Renderer(h.settings.pixelArt(), h.settings.smoothPixelArt(), h.settings.frameSmoothing());
    }
    h.renderer.setFps(fps);
    h.renderer.render(list, width, height);
  }

  public static void key(int code, String name, boolean down) {
    KeyCode key = null;
    if (name != null && name.length() == 1) {
      char c = Character.toUpperCase(name.charAt(0));
      if (c >= 'A' && c <= 'Z') {
        key = KeyCode.valueOf(String.valueOf(c));
      } else if (c >= '0' && c <= '9') {
        key = KeyCode.valueOf("DIGIT_" + c);
      }
    }
    if (key == null && (code < 48 || code > 90)) {
      key = Keys.map(code, 0, null);
    }
    if (key != null) {
      current.game.post(new InputEvent.Key(key, down));
    }
  }

  public static void typed(int codePoint) {
    current.game.post(new InputEvent.Typed(codePoint));
  }

  public static void move(double x, double y) {
    current.mouseX = x;
    current.mouseY = y;
    current.game.post(new InputEvent.Move(x, y));
  }

  public static void button(int button, boolean down) {
    MouseCode code = button == 0 ? MouseCode.LEFT : button == 1 ? MouseCode.RIGHT : MouseCode.CENTER;
    current.game.post(new InputEvent.Button(code, down, current.mouseX, current.mouseY));
  }

  public static void wheel(double steps) {
    current.game.post(new InputEvent.Wheel(steps));
  }
}
