package turtle;

import zeichnen.internal.Surface;
import zeichnen.internal.ZeichnenHost;

/** A persistent drawing surface with one turtle in its centre. */
public class Turtleflaeche implements Surface {
  private final int width;
  private final int height;
  private final int surfaceId;
  private final Zeichenturtle meineTurtle;

  public Turtleflaeche() {
    this(800, 600);
  }

  public Turtleflaeche(int width, int height) {
    this.width = width;
    this.height = height;
    surfaceId = ZeichnenHost.createSurface(width, height, true);
    ZeichnenHost.register(surfaceId, this);
    meineTurtle = new Zeichenturtle(width / 2, height / 2, this);
    ZeichnenHost.invalidate(surfaceId);
  }

  public Zeichenturtle getTurtle() { return meineTurtle; }
  public int getBreite() { return width; }
  public int getHoehe() { return height; }

  /** Internal drawing operations used by Zeichenturtle. */
  public void drawLine(int x1, int y1, int x2, int y2) {
    ZeichnenHost.drawLine(surfaceId, x1, y1, x2, y2, 0, 0, 0);
  }

  public void fillOval(int x, int y, int width, int height) {
    ZeichnenHost.fillOval(surfaceId, x, y, width, height, 0, 0, 0);
  }

  @Override
  public void paintFromHost() {
    // Turtle strokes are persistent; there is nothing to reconstruct.
    ZeichnenHost.beginPaint(surfaceId);
    ZeichnenHost.endPaint(surfaceId);
  }
}
