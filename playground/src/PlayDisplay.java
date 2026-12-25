package org.openpatch.scratch.play;

import java.util.function.Consumer;
import org.openpatch.scratch.extension.GamepadInput;
import org.openpatch.scratch.internal.platform.Display;

/** The page is the window; what remains for the library to ask for are the gamepads. */
final class PlayDisplay implements Display {
  /** Seven numbers for each gamepad: buttons, left x and y, right x and y, both triggers. */
  static native double[] gamepads(int max);

  public void pollGamepads(int maxPlayers, Consumer<GamepadInput> read) {
    double[] v = gamepads(maxPlayers);
    for (int i = 0, player = 1; i < v.length; i += 7, player++) {
      read.accept(new GamepadInput(player, (int) v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], v[i + 5], v[i + 6]));
    }
  }

  public void start(Runnable windowLoop) {}

  public void open(int width, int height, String title, boolean visible, Input input) {}

  public int[] screenSize() {
    return new int[] {1920, 1080};
  }

  public int refreshRate() {
    return 60;
  }

  public boolean vsyncNeedsFocus() {
    return false;
  }

  public boolean isFocused() {
    return true;
  }

  public void setSwapInterval(int interval) {}

  public void pollEvents() {}

  public void swapBuffers() {}

  public void waitUntil(long nanoTime) {}

  public boolean shouldClose() {
    return false;
  }

  public void requestClose() {}

  public int[] windowSize() {
    return new int[] {0, 0};
  }

  public int[] framebufferSize() {
    return new int[] {0, 0};
  }

  public boolean setFullScreen(boolean fullScreen) {
    return false;
  }

  public long createCursor(int width, int height, int[] argb, int hotX, int hotY) {
    return 0;
  }

  public void setCursor(long cursor) {}

  public void destroyCursor(long cursor) {}

  public void setClipboard(String text) {}

  public String getClipboard() {
    return "";
  }

  public String keyName(int key, int scancode) {
    return null;
  }

  public void hide() {}

  public void destroy() {}

  public String describe() {
    return "a web page";
  }
}
