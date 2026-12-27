package zeichnen;

/** A surface with methods that create and add figures directly. */
public class ImperativeZeichenflaeche extends Zeichenflaeche {
  public ImperativeZeichenflaeche() {
    super();
  }

  public ImperativeZeichenflaeche(int width, int height) {
    super(width, height);
  }

  public void zeichneRechteck(int x, int y, int width, int height, boolean filled, String color) {
    fuegeHinzu(new Rechteck(x, y, width, height, filled, color));
  }

  public void zeichneDreieck(int x1, int y1, int x2, int y2, int x3, int y3, boolean filled, String color) {
    fuegeHinzu(new Dreieck(x1, y1, x2, y2, x3, y3, filled, color));
  }

  public void zeichneOval(int x, int y, int width, int height, boolean filled, String color) {
    fuegeHinzu(new Oval(x, y, width, height, filled, color));
  }

  public void zeichneLinie(int x, int y, int xEnd, int yEnd, String color) {
    fuegeHinzu(new Linie(x, y, xEnd, yEnd, color));
  }
}
