package zeichnen;

import java.awt.Graphics;

/** A rectangle, optionally filled. */
public class Rechteck extends Figur {
  protected int breite;
  protected int hoehe;
  protected boolean gefuellt;

  public Rechteck(int x, int y, int breite, int hoehe, boolean gefuellt, String farbe) {
    super(x, y, farbe);
    this.breite = breite;
    this.hoehe = hoehe;
    this.gefuellt = gefuellt;
  }

  public Rechteck(int x, int y, int breite, int hoehe, boolean gefuellt, int rot, int gruen, int blau) {
    super(x, y, rot, gruen, blau);
    this.breite = breite;
    this.hoehe = hoehe;
    this.gefuellt = gefuellt;
  }

  @Override
  protected void zeichneDich(Graphics stift) {
    stift.setColor(farbe);
    stift.drawRect(xKoord, yKoord, breite, hoehe);
    if (gefuellt) stift.fillRect(xKoord, yKoord, breite, hoehe);
  }

  public void setzeBreite(int breite) { this.breite = breite; changed(); }
  public void setzeHoehe(int hoehe) { this.hoehe = hoehe; changed(); }
  public void setzeGefuellt(boolean gefuellt) { this.gefuellt = gefuellt; changed(); }
  public int getBreite() { return breite; }
  public int getHoehe() { return hoehe; }
  public boolean istGefuellt() { return gefuellt; }

  @Override
  protected String beschreibung() {
    return super.beschreibung() + "\t" + breite + "x" + hoehe + "\t" + (gefuellt ? "gefuellt" : "nicht gefuellt");
  }
}
