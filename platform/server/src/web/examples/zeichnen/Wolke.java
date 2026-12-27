import zeichnen.*;

/** A cloud that changes its position whenever the timer calls agiere(). */
public class Wolke extends Oval implements AgierendesObjekt {
  private int schritt = 8;

  public Wolke(int x, int y) {
    super(x, y, 140, 60, true, "hellgrau");
  }

  @Override
  public void agiere() {
    int x = getXKoord() + schritt;
    if (x < 0 || x > 660) {
      schritt = -schritt;
      x = getXKoord() + schritt;
    }
    setzeXKoord(x);
  }
}
