package zeichnen.internal;

import java.util.HashMap;
import java.util.Map;

/**
 * Bridge between the Java drawing API and its browser host.
 *
 * The native methods are implemented by packages/zeichnen/src/host.js. The
 * non-native methods are called by that host when a surface needs painting,
 * a timer fires, or a key arrives.
 */
public final class ZeichnenHost {
  private static final Map<Integer, Surface> SURFACES = new HashMap<>();

  private ZeichnenHost() {}

  public static void register(int id, Surface surface) {
    SURFACES.put(id, surface);
    registerNative(id, surface);
  }

  public static void unregister(int id) {
    SURFACES.remove(id);
    destroySurface(id);
  }

  public static void paint(int id) {
    Surface surface = SURFACES.get(id);
    if (surface != null) surface.paintFromHost();
  }

  public static void tick(int id) {
    Surface surface = SURFACES.get(id);
    if (surface != null) surface.tickFromHost();
  }

  public static void key(int id, char key) {
    Surface surface = SURFACES.get(id);
    if (surface != null) surface.keyFromHost(key);
  }

  private static native void registerNative(int id, Object surface);
  public static native int createSurface(int width, int height, boolean persistent);
  public static native void destroySurface(int id);
  public static native void invalidate(int id);
  public static native void beginPaint(int id);
  public static native void endPaint(int id);
  public static native void setTimer(int id, int milliseconds, boolean on);
  public static native void listenKeys(int id, boolean on);
  public static native void setTitle(int id, String title);
  public static native void setInfo(int id, String text, boolean visible);

  public static native void drawLine(int id, int x1, int y1, int x2, int y2, int r, int g, int b);
  public static native void drawRect(int id, int x, int y, int width, int height, int r, int g, int b);
  public static native void fillRect(int id, int x, int y, int width, int height, int r, int g, int b);
  public static native void drawOval(int id, int x, int y, int width, int height, int r, int g, int b);
  public static native void fillOval(int id, int x, int y, int width, int height, int r, int g, int b);
  public static native void drawPolyline(int id, int[] xs, int[] ys, int n, int r, int g, int b);
  public static native void drawPolygon(int id, int[] xs, int[] ys, int n, int r, int g, int b);
  public static native void fillPolygon(int id, int[] xs, int[] ys, int n, int r, int g, int b);
  public static native void drawArc(int id, int x, int y, int width, int height, int startAngle, int arcAngle, int r, int g, int b);
  public static native void fillArc(int id, int x, int y, int width, int height, int startAngle, int arcAngle, int r, int g, int b);
  public static native void drawString(int id, String text, int x, int y, int r, int g, int b);
}
