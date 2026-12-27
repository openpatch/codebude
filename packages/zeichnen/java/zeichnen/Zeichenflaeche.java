package zeichnen;

import java.awt.Graphics;
import java.util.ArrayList;
import zeichnen.internal.Surface;
import zeichnen.internal.ZeichnenHost;

/** A drawing surface containing figures in painting order. */
public class Zeichenflaeche implements Surface {
  protected ArrayList<ZeichnendesObjekt> meineFiguren = new ArrayList<>();
  protected Infofenster infoFrame;
  protected int surfaceId;
  private int width;
  private int height;
  private String title = "";
  private Graphics graphics;

  public Zeichenflaeche() {
    this(800, 600);
  }

  public Zeichenflaeche(int width, int height) {
    this.width = width;
    this.height = height;
    infoFrame = new Infofenster("Meine Figuren");
    surfaceId = ZeichnenHost.createSurface(width, height, false);
    ZeichnenHost.register(surfaceId, this);
    repaint();
  }

  public void fuegeHinzu(ZeichnendesObjekt neu) {
    addDrawing(neu);
  }

  public void fuegeHinzu(Object object) {
    if (object == null) return;
    if (object instanceof ZeichnendesObjekt drawing) {
      addDrawing(drawing);
      return;
    }
    ZusammengesetzteForm form = Objektinterpreter.interpretiere(object);
    if (form != null) addDrawing(form);
  }

  /* The Object overload must not dispatch back to a subclass overload. */
  private void addDrawing(ZeichnendesObjekt neu) {
    if (neu == null) return;
    neu.setFlaeche(this);
    meineFiguren.add(neu);
    repaint();
  }

  public void setzeEinsNachVorne(int nummer) {
    if (nummer >= 0 && nummer < meineFiguren.size() - 1) {
      ZeichnendesObjekt item = meineFiguren.get(nummer);
      meineFiguren.set(nummer, meineFiguren.get(nummer + 1));
      meineFiguren.set(nummer + 1, item);
      repaint();
    }
  }

  public void setzeEinsNachHinten(int nummer) {
    setzeEinsNachVorne(nummer - 1);
  }

  public void setzeEinsNachVorne(Figur figur) {
    setzeEinsNachVorne(gibIndex(figur));
  }

  public void setzeEinsNachHinten(Figur figur) {
    setzeEinsNachHinten(gibIndex(figur));
  }

  public void setzeGanzNachVorne(int nummer) {
    if (nummer < 0) return;
    for (int i = 0; i < meineFiguren.size() - 1 - nummer; i++) setzeEinsNachVorne(nummer + i);
  }

  public void setzeGanzNachVorne(Figur figur) {
    setzeGanzNachVorne(gibIndex(figur));
  }

  public void setzeGanzNachHinten(int nummer) {
    if (nummer >= meineFiguren.size()) return;
    for (int i = 0; i < nummer; i++) setzeEinsNachHinten(nummer - i);
  }

  public void setzeGanzNachHinten(Figur figur) {
    setzeGanzNachHinten(gibIndex(figur));
  }

  public int gibIndex(Figur figur) {
    return meineFiguren.indexOf(figur);
  }

  public void zeigeInfofenster() {
    infoFrame.setVisible(true);
    aktualisiereInfofenster();
    repaint();
  }

  protected void aktualisiereInfofenster() {
    StringBuilder text = new StringBuilder("Zeichenbare Objekte");
    for (ZeichnendesObjekt object : meineFiguren) text.append("\n").append(object);
    infoFrame.setzeText(text.toString());
    ZeichnenHost.setInfo(surfaceId, infoFrame.getText(), infoFrame.istSichtbar());
  }

  public Figur[] gibFiguren() {
    ArrayList<Figur> figures = new ArrayList<>();
    for (ZeichnendesObjekt object : meineFiguren) if (object instanceof Figur figure) figures.add(figure);
    Figur[] result = new Figur[figures.size()];
    for (int i = 0; i < result.length; i++) result[i] = figures.get(i);
    return result;
  }

  public int getBreite() { return width; }
  public int getHoehe() { return height; }
  public int getWidth() { return width; }
  public int getHeight() { return height; }

  public void repaint() {
    ZeichnenHost.invalidate(surfaceId);
  }

  public void setTitle(String title) {
    this.title = title;
    ZeichnenHost.setTitle(surfaceId, title);
  }

  public String getTitle() { return title; }

  public Graphics getGraphics() {
    if (graphics == null) graphics = new Graphics(surfaceId);
    return graphics;
  }

  /** The objects in their painting order; subclasses can add more objects. */
  protected ArrayList<ZeichnendesObjekt> zuZeichnen() {
    return new ArrayList<>(meineFiguren);
  }

  @Override
  public void paintFromHost() {
    ZeichnenHost.beginPaint(surfaceId);
    try {
      for (ZeichnendesObjekt object : zuZeichnen()) if (object != null) object.zeichneDich();
      aktualisiereInfofenster();
    } finally {
      ZeichnenHost.endPaint(surfaceId);
    }
  }
}
