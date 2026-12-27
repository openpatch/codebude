package zeichnen;

/** The text model of the optional information window. */
public class Infofenster {
  private String text;
  private boolean visible;

  public Infofenster(String text) {
    this.text = text;
  }

  public void setzeText(String text) {
    this.text = text;
  }

  public void fuegeZeileHinzu(String text) {
    this.text = (this.text == null ? "" : this.text + "\n") + text;
  }

  public void setVisible(boolean visible) {
    this.visible = visible;
  }

  public String getText() { return text; }
  public boolean istSichtbar() { return visible; }
}
