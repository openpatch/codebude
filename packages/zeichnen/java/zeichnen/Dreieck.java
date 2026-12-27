package zeichnen;

import java.awt.Graphics;

/** A triangle described by three corners. */
public class Dreieck extends Figur {
  protected boolean gefuellt;
  protected int[] meineX = new int[3];
  protected int[] meineY = new int[3];

  public Dreieck(int x1, int y1, int x2, int y2, int x3, int y3, boolean gefuellt, String farbe) {
    super(x1, y1, farbe);
    ecken(x2, y2, x3, y3, gefuellt);
  }

  public Dreieck(int x1, int y1, int x2, int y2, int x3, int y3, boolean gefuellt, int rot, int gruen, int blau) {
    super(x1, y1, rot, gruen, blau);
    ecken(x2, y2, x3, y3, gefuellt);
  }

  private void ecken(int x2, int y2, int x3, int y3, boolean gefuellt) {
    meineX[0] = xKoord; meineX[1] = x2; meineX[2] = x3;
    meineY[0] = yKoord; meineY[1] = y2; meineY[2] = y3;
    this.gefuellt = gefuellt;
  }

  @Override
  protected void zeichneDich(Graphics stift) {
    stift.setColor(farbe);
    stift.drawPolyline(meineX, meineY, meineX.length);
    stift.drawLine(meineX[2], meineY[2], meineX[0], meineY[0]);
    if (gefuellt) stift.fillPolygon(meineX, meineY, meineX.length);
  }

  public void setzeGefuellt(boolean gefuellt) { this.gefuellt = gefuellt; changed(); }

  public void setzeXWerte(int x1, int x2, int x3) {
    meineX[0] = x1; meineX[1] = x2; meineX[2] = x3;
    changed();
  }

  public void setzeYWerte(int y1, int y2, int y3) {
    meineY[0] = y1; meineY[1] = y2; meineY[2] = y3;
    changed();
  }

  public int[] getXWerte() { return meineX; }
  public int[] getYWerte() { return meineY; }
  public boolean getGefuellt() { return gefuellt; }
  public boolean istGefuellt() { return gefuellt; }

  @Override
  protected String beschreibung() {
    return super.beschreibung() + "\t (" + meineX[1] + "|" + meineY[1] + ") (" + meineX[2] + "|" + meineY[2] + ")"
        + "\t" + (gefuellt ? "gefuellt" : "nicht gefuellt");
  }
}
