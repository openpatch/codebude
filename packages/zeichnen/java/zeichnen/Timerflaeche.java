package zeichnen;

import java.util.ArrayList;
import zeichnen.internal.ZeichnenHost;

/** A Zeichenflaeche that calls agiere() on its actors at a fixed interval. */
public class Timerflaeche extends Zeichenflaeche {
  protected ArrayList<AgierendesObjekt> meineAkteure = new ArrayList<>();
  private int intervall = 1000;

  public Timerflaeche() {
    super();
    ZeichnenHost.setTimer(surfaceId, intervall, true);
  }

  public void setzeIntervall(int millis) {
    if (millis < 0) throw new RuntimeException("Invalid delay: " + millis);
    intervall = millis;
    ZeichnenHost.setTimer(surfaceId, millis, true);
  }

  @Override
  public void fuegeHinzu(ZeichnendesObjekt neu) {
    if (neu instanceof AgierendesObjekt actor) meineAkteure.add(actor);
    super.fuegeHinzu(neu);
  }

  @Override
  public void fuegeHinzu(Object object) {
    if (object instanceof AgierendesObjekt actor) meineAkteure.add(actor);
    super.fuegeHinzu(object);
  }

  protected void agiere() {
    for (AgierendesObjekt actor : new ArrayList<>(meineAkteure)) actor.agiere();
    repaint();
  }

  @Override
  public void tickFromHost() {
    agiere();
  }

  @Override
  public void aktualisiereInfofenster() {
    super.aktualisiereInfofenster();
    StringBuilder text = new StringBuilder(infoFrame.getText());
    text.append("\n\nAgierende Objekte");
    for (AgierendesObjekt actor : meineAkteure) text.append("\n").append(actor);
    infoFrame.setzeText(text.toString());
    ZeichnenHost.setInfo(surfaceId, infoFrame.getText(), infoFrame.istSichtbar());
  }
}
