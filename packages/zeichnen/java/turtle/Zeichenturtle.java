package turtle;

/** A turtle that draws lines while it moves. */
public class Zeichenturtle extends Basisturtle {
  private final Turtleflaeche flaeche;
  private double winkel;
  private boolean stiftUnten = true;

  public Zeichenturtle(int x, int y, Turtleflaeche flaeche) {
    super(x, y);
    this.flaeche = flaeche;
  }

  private void linie(int x1, int y1, int x2, int y2) {
    if (stiftUnten && flaeche != null) flaeche.drawLine(x1, y1, x2, y2);
  }

  @Override
  public void gibInfo() {
    System.out.println(info() + " Mein Winkel ist " + winkel + ".");
  }

  public void geheNachRechts(int distance) {
    linie(x, y, x + distance, y);
    moveRight(distance);
  }

  public void geheNachOben(int distance) {
    linie(x, y, x, y - distance);
    moveUp(distance);
  }

  public void machePunkt(int radius) {
    int r = radius / 2;
    if (flaeche != null) flaeche.fillOval(x - r, y - r, radius, radius);
  }

  public void drehe(double winkel) {
    this.winkel = (this.winkel + winkel) % 360;
  }

  public void geheVor(int distance) {
    int dx = (int) Math.round(distance * Math.sin(winkel * Math.PI / 180));
    int dy = (int) Math.round(distance * Math.cos(winkel * Math.PI / 180));
    linie(x, y, x + dx, y - dy);
    moveRight(dx);
    moveUp(dy);
  }

  public void warte(int dauer) {
    if (dauer < 0) throw new RuntimeException("timeout value is negative");
    try {
      Thread.sleep(dauer);
    } catch (InterruptedException ignored) {
      // Cooperative browser threads have no interrupt mechanism.
    }
  }

  public void stiftHoch() { stiftUnten = false; }
  public void stiftRunter() { stiftUnten = true; }
}
