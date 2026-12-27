import zeichnen.*;
import farbmanagment.*;
import java.awt.Graphics;

public class Main {
  public static void main(String[] args) {
    test1();
    test2();
    test3();
    test4();
    test5();
    test6();
  }

  static void test1() {
    Zeichenflaeche meineFlaeche = new Zeichenflaeche();
    Rechteck meinRechteck = new Rechteck(50, 50, 200, 300, true, 127, 127, 127);
    meineFlaeche.fuegeHinzu(meinRechteck);
    Oval o = new Oval(100, 100, 300, 50, false, "Braun");
    meineFlaeche.fuegeHinzu(o);
    Linie l = new Linie(0, 0, 500, 500, "rot");
    l.setzeSichtbar(false);
    meineFlaeche.fuegeHinzu(l);
    Dreieck d = new Dreieck(1, 2, 3, 4, 5, 6, true, "gibtsnicht");
    System.out.println(meinRechteck);
    System.out.println(o.toString());
    System.out.println(l);
    System.out.println(d);
    o.setzeFarbe("gruen");
    System.out.println(o.getFarbe() + " " + o.getRot() + " " + o.getGruen() + " " + o.getBlau());
    System.out.println(d.getFarbe());
  }

  static void test2() {
    Zeichenflaeche f = new Zeichenflaeche(400, 300);
    Rechteck a = new Rechteck(0, 0, 1, 1, true, "rot");
    Rechteck b = new Rechteck(1, 0, 1, 1, true, "rot");
    Rechteck c = new Rechteck(2, 0, 1, 1, true, "rot");
    Rechteck dd = new Rechteck(3, 0, 1, 1, true, "rot");
    f.fuegeHinzu(a); f.fuegeHinzu(b); f.fuegeHinzu(c); f.fuegeHinzu(dd);
    zeige(f, a, b, c, dd);
    a.kommeGanzVor();
    zeige(f, a, b, c, dd);
    dd.geheGanzZurueck();
    zeige(f, a, b, c, dd);
    dd.kommeEinsVor();
    zeige(f, a, b, c, dd);
    System.out.println(f.gibIndex(new Rechteck(0, 0, 1, 1, true, "rot")));
    System.out.println(f.gibIndex(a));
  }

  static void zeige(Zeichenflaeche f, Rechteck a, Rechteck b, Rechteck c, Rechteck d) {
    String s = "";
    for (Figur fig : f.gibFiguren()) {
      if (fig == a) s += "a ";
      if (fig == b) s += "b ";
      if (fig == c) s += "c ";
      if (fig == d) s += "d ";
    }
    System.out.println(s);
  }

  static void test3() {
    Zeichenflaeche meinBild = new Zeichenflaeche();
    Turm turm = new Turm(200, 300, 300, 200);
    System.out.println(Objektinterpreter.interpretiere(turm));
    System.out.println(Objektinterpreter.objectToList(turm).size());
    meinBild.fuegeHinzu(turm);
    meinBild.fuegeHinzu(new Leer());
    meinBild.fuegeHinzu(new Rechteck(0, 0, 10, 10, true, "rot"));
    System.out.println(meinBild.gibFiguren().length + 1);
  }

  static void test4() {
    ImperativesZeichnen.starteZeichenflaeche();
    ImperativesZeichnen.zeichneRechteck(230, 380, 40, 100, true, "braun");
    ImperativesZeichnen.zeichneOval(200, 300, 100, 100, true, "gruen");
    ImperativesZeichnen.zeichnePunkt(100, 100);
    ImperativesZeichnen.zeichneLinie(0, 0, 500, 500);
    ImperativesZeichnen.zeichneDreieck(0, 0, 10, 0, 5, 5, false);
    System.out.println("fertig");
  }

  static void test5() {
    Zeichenflaeche meinBild = new Zeichenflaeche();
    Quadrat q = new Quadrat(50, 400, 100, true, "gelb");
    meinBild.fuegeHinzu(q);
    System.out.println(q);

    ZusammengesetzteForm meineForm = new ZusammengesetzteForm(2);
    meineForm.getFiguren()[0] = new Oval(300, 300, 200, 200, true, "rot");
    meineForm.getFiguren()[1] = new Oval(350, 350, 100, 100, true, "gelb");
    meinBild.fuegeHinzu(meineForm);
    System.out.println(meineForm);

    AgierendesRechteck ar = new AgierendesRechteck(100, 100, 200, 300, true, "gruen");
    ar.agiere();
    System.out.println(ar.getFarbe());
    ar.agiere();
    System.out.println(ar.getFarbe() + " " + ar.getXKoord());

    System.out.println(Farbmanager.gibFarbname(Farbmanager.gibFarbe("BRAUN")) + " " + Farbmanager.gibFarbname(new Color(1, 2, 3)));
    System.out.println(new Zuordnung("Rot", Farbmanager.gibFarbe("rot")).istGleich("rOT"));
  }

  static void test6() {
    Zeichenflaeche bild = new Zeichenflaeche();
    Kreuz k = new Kreuz(10, 20);
    bild.fuegeHinzu(k);
    System.out.println(k);
    Haus h = new Haus();
    bild.fuegeHinzu(h);
    System.out.println(h);
  }
}

class Leer {
  public int getZahl() { return 3; }
}

class Turm {
  private int gesamthoehe;
  private Rechteck oben;
  private Rechteck mitte;
  private Rechteck unten;

  public Turm(int pXKoord, int pYKoord, int pGesamthoehe, int pBreite) {
    gesamthoehe = pGesamthoehe;
    oben = new Rechteck(pXKoord, pYKoord, pBreite, pGesamthoehe / 3, true, "rot");
    mitte = new Rechteck(pXKoord, pYKoord + pGesamthoehe / 3, pBreite, pGesamthoehe / 3, true, "orange");
    unten = new Rechteck(pXKoord, pYKoord + 2 * pGesamthoehe / 3, pBreite, pGesamthoehe / 3, true, "gruen");
  }
  public int getGesamthoehe() { return gesamthoehe; }
  public Rechteck getOben() { return oben; }
  public Rechteck getMitte() { return mitte; }
  public Rechteck getUnten() { return unten; }
}

class Quadrat extends Rechteck {
  public Quadrat(int pXKoord, int pYKoord, int pBreite, boolean pGefuellt, String pFarbe) {
    super(pXKoord, pYKoord, pBreite, pBreite, pGefuellt, pFarbe);
  }
}

class AgierendesRechteck extends Rechteck implements AgierendesObjekt {
  public AgierendesRechteck(int pXKoord, int pYKoord, int pBreite, int pHoehe, boolean pGefuellt, String pFarbe) {
    super(pXKoord, pYKoord, pBreite, pHoehe, pGefuellt, pFarbe);
  }
  public void bewegeDichZu(int pXKoord, int pYKoord) {
    xKoord = pXKoord;
    yKoord = pYKoord;
  }
  public void agiere() {
    if (getFarbe().equals("blau")) setzeFarbe("gruen");
    else setzeFarbe("blau");
    bewegeDichZu(xKoord + 10, yKoord + 10);
  }
}

class Kreuz extends Figur {
  Kreuz(int x, int y) { super(x, y, "blau"); }
  @Override protected void zeichneDich(Graphics stift) {
    stift.setColor(farbe);
    stift.drawLine(xKoord - 5, yKoord, xKoord + 5, yKoord);
    stift.drawLine(xKoord, yKoord - 5, xKoord, yKoord + 5);
  }
}

class Haus extends KomplexeForm {
  private Rechteck wand = new Rechteck(0, 50, 100, 100, true, "rot");
  private Dreieck dach = new Dreieck(0, 50, 50, 0, 100, 50, true, "braun");
  public Dreieck getDach() { return dach; }
  public Rechteck getAWand() { return wand; }
}
