package turtle;

/** A turtle that remembers its position but does not draw. */
public class Basisturtle {
  protected int x;
  protected int y;

  public Basisturtle(int x, int y) {
    this.x = x;
    this.y = y;
  }

  public void gibInfo() {
    System.out.print(info());
  }

  protected String info() {
    return "Meine Position ist (" + x + "|" + y + ").";
  }

  public void moveRight(int distance) { x += distance; }
  public void moveUp(int distance) { y -= distance; }

  public void zufallsposition(int maxX, int maxY) {
    x = (int) (Math.random() * maxX);
    y = (int) (Math.random() * maxY);
  }

  public int getXKoord() { return x; }
  public int getYKoord() { return y; }
}
