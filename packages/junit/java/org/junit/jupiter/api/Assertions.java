package org.junit.jupiter.api;

import java.util.Arrays;
import java.util.Iterator;
import java.util.Objects;
import org.junit.jupiter.api.function.Executable;
import org.opentest4j.AssertionFailedError;

/** The checks for tests. Same names and meaning as in JUnit 5, written for Jaja. */
public final class Assertions {
  private Assertions() {}

  private static void check(boolean ok, String message, String text) {
    if (!ok) {
      throw new AssertionFailedError(message == null ? text : message + " ==> " + text);
    }
  }

  private static String show(Object o) {
    return "<" + o + ">";
  }

  private static String expected(Object expected, Object actual) {
    return "expected: " + show(expected) + " but was: " + show(actual);
  }

  public static <T> T fail() {
    throw new AssertionFailedError("");
  }

  public static <T> T fail(String message) {
    throw new AssertionFailedError(message);
  }

  public static void assertEquals(int expected, int actual) {
    check(expected == actual, null, expected(expected, actual));
  }

  public static void assertEquals(int expected, int actual, String message) {
    check(expected == actual, message, expected(expected, actual));
  }

  public static void assertNotEquals(int unexpected, int actual) {
    check(unexpected != actual, null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(int unexpected, int actual, String message) {
    check(unexpected != actual, message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(long expected, long actual) {
    check(expected == actual, null, expected(expected, actual));
  }

  public static void assertEquals(long expected, long actual, String message) {
    check(expected == actual, message, expected(expected, actual));
  }

  public static void assertNotEquals(long unexpected, long actual) {
    check(unexpected != actual, null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(long unexpected, long actual, String message) {
    check(unexpected != actual, message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(char expected, char actual) {
    check(expected == actual, null, expected(expected, actual));
  }

  public static void assertEquals(char expected, char actual, String message) {
    check(expected == actual, message, expected(expected, actual));
  }

  public static void assertNotEquals(char unexpected, char actual) {
    check(unexpected != actual, null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(char unexpected, char actual, String message) {
    check(unexpected != actual, message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(byte expected, byte actual) {
    check(expected == actual, null, expected(expected, actual));
  }

  public static void assertEquals(byte expected, byte actual, String message) {
    check(expected == actual, message, expected(expected, actual));
  }

  public static void assertNotEquals(byte unexpected, byte actual) {
    check(unexpected != actual, null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(byte unexpected, byte actual, String message) {
    check(unexpected != actual, message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(short expected, short actual) {
    check(expected == actual, null, expected(expected, actual));
  }

  public static void assertEquals(short expected, short actual, String message) {
    check(expected == actual, message, expected(expected, actual));
  }

  public static void assertNotEquals(short unexpected, short actual) {
    check(unexpected != actual, null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(short unexpected, short actual, String message) {
    check(unexpected != actual, message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(double expected, double actual) {
    check(Double.valueOf(expected).equals(Double.valueOf(actual)), null, expected(expected, actual));
  }

  public static void assertEquals(double expected, double actual, String message) {
    check(Double.valueOf(expected).equals(Double.valueOf(actual)), message, expected(expected, actual));
  }

  public static void assertEquals(double expected, double actual, double delta) {
    check(Double.valueOf(expected).equals(Double.valueOf(actual)) || Math.abs(expected - actual) <= delta, null, expected(expected, actual));
  }

  public static void assertEquals(double expected, double actual, double delta, String message) {
    check(Double.valueOf(expected).equals(Double.valueOf(actual)) || Math.abs(expected - actual) <= delta, message, expected(expected, actual));
  }

  public static void assertNotEquals(double unexpected, double actual) {
    check(!Double.valueOf(unexpected).equals(Double.valueOf(actual)), null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(double unexpected, double actual, String message) {
    check(!Double.valueOf(unexpected).equals(Double.valueOf(actual)), message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(float expected, float actual) {
    check(Float.valueOf(expected).equals(Float.valueOf(actual)), null, expected(expected, actual));
  }

  public static void assertEquals(float expected, float actual, String message) {
    check(Float.valueOf(expected).equals(Float.valueOf(actual)), message, expected(expected, actual));
  }

  public static void assertEquals(float expected, float actual, float delta) {
    check(Float.valueOf(expected).equals(Float.valueOf(actual)) || Math.abs(expected - actual) <= delta, null, expected(expected, actual));
  }

  public static void assertEquals(float expected, float actual, float delta, String message) {
    check(Float.valueOf(expected).equals(Float.valueOf(actual)) || Math.abs(expected - actual) <= delta, message, expected(expected, actual));
  }

  public static void assertNotEquals(float unexpected, float actual) {
    check(!Float.valueOf(unexpected).equals(Float.valueOf(actual)), null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(float unexpected, float actual, String message) {
    check(!Float.valueOf(unexpected).equals(Float.valueOf(actual)), message, "expected: not equal but was: " + show(actual));
  }

  public static void assertEquals(Object expected, Object actual) {
    check(Objects.equals(expected, actual), null, expected(expected, actual));
  }

  public static void assertEquals(Object expected, Object actual, String message) {
    check(Objects.equals(expected, actual), message, expected(expected, actual));
  }

  public static void assertNotEquals(Object unexpected, Object actual) {
    check(!Objects.equals(unexpected, actual), null, "expected: not equal but was: " + show(actual));
  }

  public static void assertNotEquals(Object unexpected, Object actual, String message) {
    check(!Objects.equals(unexpected, actual), message, "expected: not equal but was: " + show(actual));
  }

  public static void assertTrue(boolean condition) {
    check(condition, null, expected(true, false));
  }

  public static void assertTrue(boolean condition, String message) {
    check(condition, message, expected(true, false));
  }

  public static void assertFalse(boolean condition) {
    check(!condition, null, expected(false, true));
  }

  public static void assertFalse(boolean condition, String message) {
    check(!condition, message, expected(false, true));
  }

  public static void assertNull(Object actual) {
    check(actual == null, null, expected(null, actual));
  }

  public static void assertNull(Object actual, String message) {
    check(actual == null, message, expected(null, actual));
  }

  public static void assertNotNull(Object actual) {
    check(actual != null, null, "expected: not <null>");
  }

  public static void assertNotNull(Object actual, String message) {
    check(actual != null, message, "expected: not <null>");
  }

  public static void assertSame(Object expected, Object actual) {
    check(expected == actual, null, expected(expected, actual));
  }

  public static void assertSame(Object expected, Object actual, String message) {
    check(expected == actual, message, expected(expected, actual));
  }

  public static void assertNotSame(Object unexpected, Object actual) {
    check(unexpected != actual, null, "expected: not same but was: " + show(actual));
  }

  public static void assertNotSame(Object unexpected, Object actual, String message) {
    check(unexpected != actual, message, "expected: not same but was: " + show(actual));
  }

  public static void assertArrayEquals(int[] expected, int[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(int[] expected, int[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(long[] expected, long[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(long[] expected, long[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(double[] expected, double[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(double[] expected, double[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(char[] expected, char[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(char[] expected, char[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(boolean[] expected, boolean[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(boolean[] expected, boolean[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(byte[] expected, byte[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(byte[] expected, byte[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(float[] expected, float[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(float[] expected, float[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(short[] expected, short[] actual) {
    check(Arrays.equals(expected, actual), null, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(short[] expected, short[] actual, String message) {
    check(Arrays.equals(expected, actual), message, expected(Arrays.toString(expected), Arrays.toString(actual)));
  }

  public static void assertArrayEquals(Object[] expected, Object[] actual) {
    check(Arrays.deepEquals(expected, actual), null, expected(Arrays.deepToString(expected), Arrays.deepToString(actual)));
  }

  public static void assertArrayEquals(Object[] expected, Object[] actual, String message) {
    check(Arrays.deepEquals(expected, actual), message, expected(Arrays.deepToString(expected), Arrays.deepToString(actual)));
  }

  public static void assertIterableEquals(Iterable<?> expected, Iterable<?> actual) {
    Iterator<?> a = expected.iterator();
    Iterator<?> b = actual.iterator();
    boolean same = true;
    while (same && a.hasNext() && b.hasNext()) {
      same = Objects.equals(a.next(), b.next());
    }
    check(same && !a.hasNext() && !b.hasNext(), null, expected(expected, actual));
  }

  public static void assertIterableEquals(Iterable<?> expected, Iterable<?> actual, String message) {
    Iterator<?> a = expected.iterator();
    Iterator<?> b = actual.iterator();
    boolean same = true;
    while (same && a.hasNext() && b.hasNext()) {
      same = Objects.equals(a.next(), b.next());
    }
    check(same && !a.hasNext() && !b.hasNext(), message, expected(expected, actual));
  }

  public static <T> T assertInstanceOf(Class<T> type, Object actual) {
    check(type.isInstance(actual), null, "expected type: " + show(type.getName()) + " but was: " + show(actual));
    return type.cast(actual);
  }

  public static <T> T assertInstanceOf(Class<T> type, Object actual, String message) {
    check(type.isInstance(actual), message, "expected type: " + show(type.getName()) + " but was: " + show(actual));
    return type.cast(actual);
  }

  public static <T extends Throwable> T assertThrows(Class<T> type, Executable code) {
    try {
      code.execute();
    } catch (Throwable e) {
      check(type.isInstance(e), null, "expected: " + show(type.getName()) + " but was: " + show(e));
      return type.cast(e);
    }
    check(false, null, "expected " + type.getName() + " to be thrown, but nothing was thrown");
    return null;
  }

  public static <T extends Throwable> T assertThrows(Class<T> type, Executable code, String message) {
    try {
      code.execute();
    } catch (Throwable e) {
      check(type.isInstance(e), message, "expected: " + show(type.getName()) + " but was: " + show(e));
      return type.cast(e);
    }
    check(false, message, "expected " + type.getName() + " to be thrown, but nothing was thrown");
    return null;
  }

  public static void assertDoesNotThrow(Executable code) {
    try {
      code.execute();
    } catch (Throwable e) {
      check(false, null, "unexpected exception thrown: " + e);
    }
  }

  public static void assertDoesNotThrow(Executable code, String message) {
    try {
      code.execute();
    } catch (Throwable e) {
      check(false, message, "unexpected exception thrown: " + e);
    }
  }

  public static void assertAll(Executable... checks) {
    int failed = 0;
    String text = "";
    for (Executable check : checks) {
      try {
        check.execute();
      } catch (Throwable e) {
        failed++;
        text += "\n\t" + e.getMessage();
      }
    }
    check(failed == 0, null, "Multiple Failures (" + failed + " failures)" + text);
  }
}
