package parity;

import org.openpatch.scratch.HeadlessGame;
import org.openpatch.scratch.internal.Game;
import org.openpatch.scratch.internal.render.Renderer;

/** Runs a probe without a window; the page draws and saves the frames. */
public class Drive {
  static HeadlessGame game;
  static VisualProbe.FrameSaver saver;
  static Renderer renderer;

  public static void setup(boolean features) {
    saver = new VisualProbe.FrameSaver(null);
    game = new HeadlessGame(480, 360);
    game.setStage(features ? new FeatureProbe(saver) : new VisualProbe(saver));
    renderer = new Renderer(false, false, 0);
  }

  public static boolean tick() {
    game.runTicks(1);
    return !game.hasEnded();
  }

  /** The frame as the desktop's FrameSaver saves it. */
  public static int[] capture() {
    return renderer.capture(Game.current().drawList(), true);
  }
}
