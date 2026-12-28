package org.openpatch.scratch.play;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.openpatch.scratch.internal.platform.AudioDevice;
import org.openpatch.scratch.internal.platform.Display;
import org.openpatch.scratch.internal.platform.Gl;
import org.openpatch.scratch.internal.platform.Platform;

/** The browser side of the library: native methods are JavaScript functions of the package. */
public class PlayPlatform implements Platform {
  static native Gl gl0();
  static native int[] image(String name, byte[] encoded);
  static native String[] list(String folder);
  static native int[] ogg(byte[] encoded);
  static native byte[] samples(byte[] encoded, int bytes);
  static native byte[] png(String path, int width, int height, int[] argb);

  /**
   * Field access by Java name, for save codecs: Jaja has no reflection and the compiler keeps
   * private fields private, so a game that wants to persist its state reads and writes them
   * through here. The host looks up the compiled property, "_name" (or "_name$Owner" when a
   * superclass declares the same field); runtime classes keep their plain names.
   */
  public static native Object getField(Object target, String name);

  /** The write side of {@link #getField(Object, String)}. */
  public static native void setField(Object target, String name, Object value);

  /**
   * The write side of {@link #getField(Object, String)} for a double field. A double passed through
   * {@link #setField(Object, String, Object)} arrives boxed as a java.lang.Double object, which the
   * compiled arithmetic cannot use; the primitive parameter here keeps it a raw number.
   */
  public static native void setDouble(Object target, String name, double value);

  public static void install() {
    Platform.install(new PlayPlatform());
  }

  public Gl gl() {
    return gl0();
  }

  private final Display display = new PlayDisplay();

  public Display display() {
    return this.display;
  }

  public AudioDevice openAudio() {
    return PlayAudio.open() ? new PlayAudio() : null;
  }

  /** width, height, then the pixels */
  public Pixmap decodeImage(byte[] encoded, String name) throws IOException {
    int[] r = image(name, encoded);
    if (r == null) {
      throw new IOException("The browser cannot read the image " + name);
    }
    int[] argb = new int[r.length - 2];
    System.arraycopy(r, 2, argb, 0, argb.length);
    return new Pixmap(r[0], r[1], argb);
  }

  /** The program finds the picture where it saved it; the player finds it in the downloads. */
  public void writePng(Path file, Pixmap image) throws IOException {
    byte[] encoded = png(file.toString(), image.width(), image.height(), image.argb());
    if (file.getParent() != null) {
      Files.createDirectories(file.getParent());
    }
    Files.write(file, encoded);
  }

  /** The samples stay silent: the browser decodes the file itself when it is played. */
  public Pcm decodeVorbis(byte[] encoded, String name) throws IOException {
    int[] r = ogg(encoded);
    return new Pcm(r[0], r[1], samples(encoded, r[0] * r[2] * 2));
  }

  public void showError(String title, String message) {}

  public void exit(int status) {}

  public void halt(int status) {}

  public Path classpathFolder(String folder) {
    return null;
  }

  public List<String> listResources(String folder) {
    return List.of(list(folder));
  }

  public Object codeLocation(Class<?> type) {
    return null;
  }
}
