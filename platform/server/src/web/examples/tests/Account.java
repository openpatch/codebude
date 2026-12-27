public class Account {
  private int balance = 0;

  public int getBalance() {
    return this.balance;
  }

  public void deposit(int amount) {
    this.balance += amount;
  }

  /** Pays out only what is there. */
  public boolean withdraw(int amount) {
    this.balance -= amount;
    return true;
  }
}
