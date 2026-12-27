package zeichnen;

import java.awt.Graphics;

/** A line between two points. */
public class Linie extends Figur {
  protected int xEnde;
  protected int yEnde;

  public Linie(int x, int y, int xEnde, int yEnde, String farbe) {
    super(x, y, farbe);
    this.xEnde = xEnde;
    this.yEnde = yEnde;
  }

  public Linie(int x, int y, int xEnde, int yEnde, int rot, int gruen, int blau) {
    super(x, y, rot, gruen, blau);
    this.xEnde = xEnde;
    this.yEnde = yEnde;
  }

  public void setzeXEnde(int xEnde) { this.xEnde = xEnde; changed(); }
  public void setzeYEnde(int yEnde) { this.yEnde = yEnde; changed(); }
  public int getXEnde() { return xEnde; }
  public int getYEnde() { return yEnde; }

  @Override
  protected void zeichneDich(Graphics stift) {
    stift.setColor(farbe);
    stift.drawLine(xKoord, yKoord, xEnde, yEnde);
  }

  @Override
  protected String beschreibung() {
    return super.beschreibung() + "\t (" + xEnde + " | " + yEnde + ")";
  }
}
