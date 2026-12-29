package org.openpatch.scratch.internal.window;

import org.openpatch.scratch.KeyCode;

/** Lets the page use the desktop's key table. name: what the key types on this keyboard layout. */
public final class KeyBridge {
  public static KeyCode map(int code, String name) {
    if (name != null && name.length() == 1) {
      char c = Character.toUpperCase(name.charAt(0));
      if (c >= 'A' && c <= 'Z') {
        return KeyCode.valueOf(String.valueOf(c));
      }
      if (c >= '0' && c <= '9') {
        return KeyCode.valueOf("DIGIT_" + c);
      }
    }
    return code >= 48 && code <= 90 ? null : Keys.map(code, 0, null);
  }
}
