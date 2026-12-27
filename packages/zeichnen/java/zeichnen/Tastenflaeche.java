package zeichnen;

import java.util.ArrayList;
import zeichnen.internal.ZeichnenHost;

/** A Timerflaeche whose steuerbare objects receive typed keys. */
public class Tastenflaeche extends Timerflaeche {
  protected ArrayList<SteuerbaresObjekt> meineReagierendenObjekte = new ArrayList<>();

  public Tastenflaeche() {
    super();
    ZeichnenHost.listenKeys(surfaceId, true);
  }

  public void fuegeHinzu(SteuerbaresObjekt neu) {
    if (neu == null) throw new NullPointerException("Das hinzuzufügende Objekt ist null.");
    neu.setFlaeche(this);
    meineReagierendenObjekte.add(neu);
    repaint();
  }

  @Override
  protected ArrayList<ZeichnendesObjekt> zuZeichnen() {
    ArrayList<ZeichnendesObjekt> result = super.zuZeichnen();
    result.addAll(meineReagierendenObjekte);
    return result;
  }

  @Override
  public void keyFromHost(char key) {
    for (SteuerbaresObjekt object : new ArrayList<>(meineReagierendenObjekte)) object.reagiereAufTaste(key);
    repaint();
  }

  @Override
  public void aktualisiereInfofenster() {
    super.aktualisiereInfofenster();
    StringBuilder text = new StringBuilder(infoFrame.getText());
    text.append("\n\nSteuerbare Objekte");
    for (SteuerbaresObjekt object : meineReagierendenObjekte) text.append("\n").append(object);
    infoFrame.setzeText(text.toString());
    ZeichnenHost.setInfo(surfaceId, infoFrame.getText(), infoFrame.istSichtbar());
  }
}
