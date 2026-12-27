package farbmanagment;

import java.awt.Color;

/** Associates a name with a colour. */
public class Zuordnung {
  private final String bezeichnung;
  private final Color farbe;

  public Zuordnung(String bezeichnung, Color farbe) {
    this.bezeichnung = bezeichnung;
    this.farbe = farbe;
  }

  public boolean istGleich(String bezeichnung) {
    return this.bezeichnung != null && bezeichnung != null && this.bezeichnung.equalsIgnoreCase(bezeichnung);
  }

  public boolean istGleich(Color farbe) {
    return this.farbe != null && farbe != null && this.farbe.equals(farbe);
  }

  public String getBezeichnung() { return bezeichnung; }
  public Color getFarbe() { return farbe; }
}
