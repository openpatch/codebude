package org.openpatch.scratch.internal.window;

import java.util.List;
import org.openpatch.scratch.KeyCode;
import org.openpatch.scratch.MouseCode;
import org.openpatch.scratch.Window;
import org.openpatch.scratch.extension.Extension;
import org.openpatch.scratch.internal.Game;
import org.openpatch.scratch.internal.draw.CursorDraw;
import org.openpatch.scratch.internal.draw.DrawList;
import org.openpatch.scratch.internal.image.Image;
import org.openpatch.scratch.internal.input.InputEvent;
import org.openpatch.scratch.internal.loop.TickClock;
import org.openpatch.scratch.internal.platform.Display;
import org.openpatch.scratch.internal.platform.Platform;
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
  private boolean fullScreen;
  /** What the game asked for: 1 full screen, 0 windowed, -1 nothing. */
  private int fullScreenRequest = -1;

  private WindowHost(Game game, Settings settings) {
    this.game = game;
    this.settings = settings;
  }

  public static WindowHost start(Game game, Window window, Settings settings) {
    current = new WindowHost(game, settings);
    game.onExit(window::whenExits);
    Display display = Platform.get().display();
    game.useClipboard(new Game.Clipboard() {
      public void set(String text) {
        display.setClipboard(text);
      }

      public String get() {
        return display.getClipboard();
      }
    });
    return current;
  }

  public void close() {
    this.closed = true;
  }

  public boolean isFullScreen() {
    return this.fullScreenRequest >= 0 ? this.fullScreenRequest == 1 : this.fullScreen;
  }

  public void setFullScreen(boolean on) {
    this.fullScreenRequest = on ? 1 : 0;
  }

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

  /** What the game asked for since the last call, see fullScreenRequest. */
  public static int takeFullScreenRequest() {
    int request = current.fullScreenRequest;
    current.fullScreenRequest = -1;
    return request;
  }

  public static void fullScreenChanged(boolean on) {
    current.fullScreen = on;
  }

  /** Hitboxes, positions and more; its panel in the corner of the stage has the choices. */
  public static void toggleDebug() {
    current.game.setDebug(!current.game.isDebug());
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
    h.updateCursor(list.cursor());
    List<Game.Screenshot> screenshots = h.game.takeScreenshots(list.stageId());
    if (!screenshots.isEmpty()) {
      int[] pixels = h.renderer.capture(list);
      for (Game.Screenshot s : screenshots) {
        h.game.screenshotTaken(s, list.width(), list.height(), pixels);
      }
    }
  }

  private Image cursorImage;
  private long cursor;

  /** A stage's own mouse pointer: made once per image, the system's again for none. */
  private void updateCursor(CursorDraw wanted) {
    Image image = wanted == null ? null : wanted.image();
    if (image == this.cursorImage) {
      return;
    }
    this.cursorImage = image;
    Display display = Platform.get().display();
    long old = this.cursor;
    this.cursor = image == null ? 0
        : display.createCursor(image.getWidth(), image.getHeight(), image.getArgb(), wanted.hotX(), wanted.hotY());
    display.setCursor(this.cursor);
    if (old != 0) {
      display.destroyCursor(old);
    }
  }

  public static void key(int code, String name, boolean down) {
    if (code == 301) { // F12
      if (down) {
        toggleDebug();
      }
      return;
    }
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
