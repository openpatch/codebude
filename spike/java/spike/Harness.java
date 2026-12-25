package spike;

import bench.Ball;
import bench.Compute;
import bench.Mover;
import org.openpatch.scratch.Stage;
import org.openpatch.scratch.Sprite;
import org.openpatch.scratch.internal.Game;
import org.openpatch.scratch.internal.draw.DrawList;
import org.openpatch.scratch.HeadlessGame;
import org.openpatch.scratch.internal.render.Renderer;

/** What the host page does: builds a scene, runs ticks, draws. The same source runs on the JVM. */
public class Harness {
  static HeadlessGame game;
  static Stage stage;
  static Renderer renderer;
  static int width, height;

  public static void setup(String scene, int n, int w, int h) {
    width = w;
    height = h;
    game = new HeadlessGame(w, h);
    stage = new Stage();
    for (int i = 0; i < n; i++) {
      stage.add(scene.equals("collide") ? new Ball(i) : new Mover(i));
    }
    game.setStage(stage);
  }

  public static void tick() {
    game.runTicks(1);
  }

  public static int drawList() {
    int n = 0;
    for (org.openpatch.scratch.internal.draw.LayerDraw l : Game.current().drawList().layers()) {
      n += l.items().size();
    }
    return n;
  }

  public static void render(int fbw, int fbh) {
    if (renderer == null) {
      renderer = new Renderer(false, false, 0);
    }
    renderer.render(Game.current().drawList(), fbw, fbh);
  }

  /** The state of all sprites as one number, to compare the runs exactly. */
  public static String checksum() {
    long h = 7;
    int bounces = 0;
    for (Sprite s : stage.getAll()) {
      h = h * 31 + Double.doubleToLongBits(s.getX());
      h = h * 31 + Double.doubleToLongBits(s.getY());
      h = h * 31 + Double.doubleToLongBits(s.getDirection());
      bounces += ((Mover) s).getBounces();
    }
    return h + " bounces=" + bounces;
  }

  public static String compute(String what) {
    return Compute.run(what);
  }

  public static void endless() {
    Compute.endless();
  }

  public static void main(String[] args) {
    for (String what : new String[] {"fib", "primes", "bubble", "shapes"}) {
      String r = "";
      long best = Long.MAX_VALUE;
      for (int i = 0; i < 8; i++) {
        long t = System.nanoTime();
        r = compute(what);
        best = Math.min(best, System.nanoTime() - t);
      }
      System.out.println("compute " + what + " " + r + " " + best / 1e6 + " ms");
    }
    for (String a : args) {
      String scene = a.split(":")[0];
      int n = Integer.parseInt(a.split(":")[1]);
      setup(scene, n, 960, 720);
      for (int i = 0; i < 300; i++) {
        tick();
      }
      long t = System.nanoTime();
      for (int i = 0; i < 300; i++) {
        tick();
      }
      double ms = (System.nanoTime() - t) / 300 / 1e6;
      t = System.nanoTime();
      int items = 0;
      for (int i = 0; i < 300; i++) {
        items = drawList();
      }
      System.out.println(scene + " " + n + " tick " + ms + " ms, drawList " + (System.nanoTime() - t) / 300 / 1e6 + " ms, items " + items + " state " + checksum());
    }
  }
}
