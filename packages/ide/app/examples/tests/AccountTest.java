import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

public class AccountTest {
  private Account account;

  @BeforeEach
  void openAccount() {
    this.account = new Account();
    this.account.deposit(50);
  }

  @Test
  void depositAddsUp() {
    this.account.deposit(20);
    assertEquals(70, this.account.getBalance());
  }

  @Test
  void withdrawTakesMoney() {
    assertTrue(this.account.withdraw(30));
    assertEquals(20, this.account.getBalance());
  }

  @Test
  void tooMuchIsRefused() {
    assertFalse(this.account.withdraw(80));
  }

  @Test
  void balanceNeverGetsNegative() {
    this.account.withdraw(80);
    assertEquals(50, this.account.getBalance());
  }
}
