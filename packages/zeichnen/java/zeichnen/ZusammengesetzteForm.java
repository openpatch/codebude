package zeichnen;

/** A fixed-size collection of figures treated as one drawable object. */
public class ZusammengesetzteForm implements ZeichnendesObjekt {
  protected Figur[] meineFiguren;
  private Zeichenflaeche meinFrame;
  private String bezeichnung;

  public ZusammengesetzteForm(int anzahl) {
    meineFiguren = new Figur[anzahl];
  }

  protected void setzeBezeichnung(String bezeichnung) {
    this.bezeichnung = bezeichnung;
  }

  @Override
  public void setFlaeche(Zeichenflaeche frame) {
    meinFrame = frame;
    for (Figur figure : meineFiguren) if (figure != null) figure.setFlaeche(frame);
  }

  @Override
  public void zeichneDich() {
    for (Figur figure : meineFiguren) if (figure != null) figure.zeichneDich();
  }

  public void setzeTeil(int nummer, Figur figur) {
    if (figur == null) return;
    checkIndex(nummer);
    meineFiguren[nummer] = figur;
    figur.setFlaeche(meinFrame);
    if (meinFrame != null) meinFrame.repaint();
  }

  public void setzeFarbe(int nummer, String farbe) {
    checkIndex(nummer);
    if (meineFiguren[nummer] != null) meineFiguren[nummer].setzeFarbe(farbe);
  }

  public void setzeSichtbar(boolean sichtbar) {
    for (Figur figure : meineFiguren) if (figure != null) figure.setzeSichtbar(sichtbar);
  }

  public Figur getTeil(int nummer) {
    checkIndex(nummer);
    return meineFiguren[nummer];
  }

  public Figur[] getFiguren() {
    return meineFiguren;
  }

  private void checkIndex(int nummer) {
    if (nummer < 0 || nummer >= meineFiguren.length) throw new IndexOutOfBoundsException("Index " + nummer + " out of bounds for length " + meineFiguren.length);
  }

  @Override
  public String toString() {
    StringBuilder result = new StringBuilder(String.valueOf(bezeichnung));
    for (Figur figure : meineFiguren) result.append("\n * ").append(figure).append(" *");
    return result.toString();
  }
}
