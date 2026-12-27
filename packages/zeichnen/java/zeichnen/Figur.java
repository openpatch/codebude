package zeichnen;

import farbmanagment.Farbmanager;
import java.awt.Color;
import java.awt.Graphics;

/** Base class of all figures on a Zeichenflaeche. */
public abstract class Figur implements ZeichnendesObjekt {
  protected int xKoord;
  protected int yKoord;
  protected Color farbe;
  protected boolean sichtbar = true;
  protected Zeichenflaeche meinFrame;

  public Figur(int xKoord, int yKoord, String farbe) {
    this(xKoord, yKoord, Farbmanager.gibFarbe(farbe));
  }

  public Figur(int xKoord, int yKoord, int rot, int gruen, int blau) {
    this(xKoord, yKoord, rgb(rot, gruen, blau));
  }

  private static Color rgb(int rot, int gruen, int blau) {
    StringBuilder bad = new StringBuilder();
    if (rot < 0 || rot > 255) bad.append(" Red");
    if (gruen < 0 || gruen > 255) bad.append(" Green");
    if (blau < 0 || blau > 255) bad.append(" Blue");
    if (bad.length() > 0) throw new RuntimeException("Color parameter outside of expected range:" + bad);
    return new Color(rot, gruen, blau);
  }

  private Figur(int xKoord, int yKoord, Color farbe) {
    this.xKoord = xKoord;
    this.yKoord = yKoord;
    this.farbe = farbe;
  }

  @Override
  public void setFlaeche(Zeichenflaeche frame) {
    meinFrame = frame;
    changed();
  }

  public void setzeFarbe(String farbe) {
    this.farbe = Farbmanager.gibFarbe(farbe);
    changed();
  }

  public void setzeFarbe(int rot, int gruen, int blau) {
    farbe = rgb(rot, gruen, blau);
    changed();
  }

  public void setzeXKoord(int xKoord) {
    this.xKoord = xKoord;
    changed();
  }

  public void setzeYKoord(int yKoord) {
    this.yKoord = yKoord;
    changed();
  }

  @Override
  public void zeichneDich() {
    if (sichtbar && meinFrame != null) zeichneDich(meinFrame.getGraphics());
  }

  protected abstract void zeichneDich(Graphics stift);

  public int getXKoord() { return xKoord; }
  public int getYKoord() { return yKoord; }
  public String getFarbe() { return Farbmanager.gibFarbname(farbe); }
  public int getRot() { return farbe.red; }
  public int getGruen() { return farbe.green; }
  public int getBlau() { return farbe.blue; }

  public void setzeSichtbar(boolean sichtbar) {
    this.sichtbar = sichtbar;
    changed();
  }

  public boolean istSichtbar() { return sichtbar; }

  protected void changed() {
    if (meinFrame != null) meinFrame.repaint();
  }

  protected String beschreibung() {
    String klasse = "class " + getClass().getName();
    String line = klasse + " ".repeat(Math.max(0, 30 - klasse.length()))
        + "\t (" + xKoord + " | " + yKoord + ") \t " + getFarbe();
    return line.substring(klasse.lastIndexOf('.') + 1) + "\t" + (sichtbar ? "sichtbar" : "unsichtbar");
  }

  @Override
  public String toString() {
    return beschreibung();
  }

  private Zeichenflaeche frameOrNPE() {
    if (meinFrame == null) throw new NullPointerException("Die Figur wurde noch keiner Zeichenfläche hinzugefügt.");
    return meinFrame;
  }

  public void kommeEinsVor() { frameOrNPE().setzeEinsNachVorne(this); }
  public void kommeGanzVor() { frameOrNPE().setzeGanzNachVorne(this); }
  public void geheEinsZurueck() { frameOrNPE().setzeEinsNachHinten(this); }
  public void geheGanzZurueck() { frameOrNPE().setzeGanzNachHinten(this); }
}
