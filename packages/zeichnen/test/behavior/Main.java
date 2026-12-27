import zeichnen.*;
import java.awt.Graphics;
import static zeichnen.ImperativesZeichnen.*;

public class Main {
  static int ticks;
  static String keys = "";

  public static class Actor extends Rechteck implements AgierendesObjekt {
    Actor() { super(0, 0, 5, 5, true, "rot"); }
    @Override public void agiere() {
      ticks++;
      setzeXKoord(getXKoord() + 1);
    }
  }

  public static class KeyObject implements SteuerbaresObjekt {
    private Zeichenflaeche flaeche;
    @Override public void setFlaeche(Zeichenflaeche flaeche) { this.flaeche = flaeche; }
    @Override public void zeichneDich() {}
    @Override public void reagiereAufTaste(char key) { keys += key; }
  }

  public static class RepaintForm extends Figur {
    private boolean changed;
    RepaintForm() { super(0, 0, "blau"); }
    @Override protected void zeichneDich(Graphics graphics) {
      if (!changed) {
        changed = true;
        setzeXKoord(20); // asks for another pass while this pass is running
      }
      graphics.setColor(farbe);
      graphics.drawLine(xKoord, 0, xKoord, 10);
    }
  }

  public static class BaseForm extends KomplexeForm {
    public Figur getZ() { return new Rechteck(1, 1, 2, 2, true, "rot"); }
  }

  public static class ChildForm extends BaseForm {
    public Figur getA() { return new Rechteck(2, 2, 2, 2, true, "blau"); }
  }

  public static void main(String[] args) {
    Tastenflaeche flaeche = new Tastenflaeche();
    flaeche.setzeIntervall(15);
    flaeche.fuegeHinzu(new Actor());
    flaeche.fuegeHinzu(new KeyObject());

    Zeichenflaeche repaint = new Zeichenflaeche(100, 100);
    repaint.fuegeHinzu(new RepaintForm());

    starteZeichenflaeche();
    zeichnePunkt(1, 2);

    turtle.Turtleflaeche turtles = new turtle.Turtleflaeche(40, 40);
    turtle.Zeichenturtle turtle = turtles.getTurtle();
    turtle.geheVor(5);
    turtle.warte(5);

    System.out.println(new ChildForm());
    System.out.println("ready");
    warte(55);
    System.out.println("main-done " + ticks);
  }
}
