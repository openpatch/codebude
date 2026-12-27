package java.awt;

import zeichnen.internal.ZeichnenHost;

/** The drawing primitives of java.awt.Graphics used by Zeichnen mit Java. */
public class Graphics {
  private final int surface;
  private Color color = Color.BLACK;

  public Graphics(int surface) {
    this.surface = surface;
  }

  public void setColor(Color color) {
    if (color != null) this.color = color;
  }

  public Color getColor() {
    return color;
  }

  public void drawLine(int x1, int y1, int x2, int y2) {
    ZeichnenHost.drawLine(surface, x1, y1, x2, y2, color.red, color.green, color.blue);
  }

  public void drawRect(int x, int y, int width, int height) {
    ZeichnenHost.drawRect(surface, x, y, width, height, color.red, color.green, color.blue);
  }

  public void fillRect(int x, int y, int width, int height) {
    ZeichnenHost.fillRect(surface, x, y, width, height, color.red, color.green, color.blue);
  }

  public void drawOval(int x, int y, int width, int height) {
    ZeichnenHost.drawOval(surface, x, y, width, height, color.red, color.green, color.blue);
  }

  public void fillOval(int x, int y, int width, int height) {
    ZeichnenHost.fillOval(surface, x, y, width, height, color.red, color.green, color.blue);
  }

  public void drawPolyline(int[] xs, int[] ys, int n) {
    ZeichnenHost.drawPolyline(surface, xs, ys, n, color.red, color.green, color.blue);
  }

  public void drawPolygon(int[] xs, int[] ys, int n) {
    ZeichnenHost.drawPolygon(surface, xs, ys, n, color.red, color.green, color.blue);
  }

  public void fillPolygon(int[] xs, int[] ys, int n) {
    ZeichnenHost.fillPolygon(surface, xs, ys, n, color.red, color.green, color.blue);
  }

  public void drawArc(int x, int y, int width, int height, int startAngle, int arcAngle) {
    ZeichnenHost.drawArc(surface, x, y, width, height, startAngle, arcAngle, color.red, color.green, color.blue);
  }

  public void fillArc(int x, int y, int width, int height, int startAngle, int arcAngle) {
    ZeichnenHost.fillArc(surface, x, y, width, height, startAngle, arcAngle, color.red, color.green, color.blue);
  }

  public void drawString(String text, int x, int y) {
    if (text != null) ZeichnenHost.drawString(surface, text, x, y, color.red, color.green, color.blue);
  }
}
