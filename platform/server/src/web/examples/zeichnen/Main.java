import zeichnen.*;

public class Main {
  public static void main(String[] args) {
    Tastenflaeche flaeche = new Tastenflaeche();
    flaeche.setTitle("Mein interaktives Haus");
    flaeche.setzeIntervall(50);

    // The cloud is moved by the timer; the ball is moved with W/A/S/D.
    flaeche.fuegeHinzu(new Wolke(500, 100));
    flaeche.fuegeHinzu(new Oval(640, 60, 100, 100, true, "gelb"));
    flaeche.fuegeHinzu(new Rechteck(200, 260, 400, 240, true, "gelb"));
    flaeche.fuegeHinzu(new Dreieck(160, 260, 400, 100, 640, 260, true, "rot"));
    flaeche.fuegeHinzu(new Rechteck(360, 380, 80, 120, true, "braun"));
    flaeche.fuegeHinzu(new Rechteck(240, 310, 90, 80, true, "blau"));
    flaeche.fuegeHinzu(new Linie(285, 310, 285, 390, "weiss"));
    flaeche.fuegeHinzu(new Linie(240, 350, 330, 350, "weiss"));
    flaeche.fuegeHinzu(new Linie(100, 540, 700, 540, "gruen"));
    flaeche.fuegeHinzu(new BeweglicherBall(60, 450));

    System.out.println("W/A/S/D bewegt den roten Ball. Die Wolke bewegt sich automatisch.");
  }
}
