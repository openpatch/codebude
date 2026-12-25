package spike;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;
import org.openpatch.scratch.internal.platform.AudioDevice;
import org.openpatch.scratch.internal.platform.Display;
import org.openpatch.scratch.internal.platform.Gl;
import org.openpatch.scratch.internal.platform.Platform;

/** The browser side of the library: native methods are JavaScript functions of the package. */
public class SpikePlatform implements Platform {
  static native Gl gl0();
  static native int[] image(String name, byte[] encoded);

  public static void install() {
    Platform.install(new SpikePlatform());
  }

  public Gl gl() {
    return gl0();
  }

  public Display display() {
    throw new UnsupportedOperationException();
  }

  public AudioDevice openAudio() {
    return null;
  }

  /** width, height, then the pixels */
  public Pixmap decodeImage(byte[] encoded, String name) throws IOException {
    int[] r = image(name, encoded);
    int[] argb = new int[r.length - 2];
    System.arraycopy(r, 2, argb, 0, argb.length);
    return new Pixmap(r[0], r[1], argb);
  }

  public void writePng(Path file, Pixmap image) throws IOException {}

  public Pcm decodeVorbis(byte[] encoded, String name) throws IOException {
    return null;
  }

  public void showError(String title, String message) {}

  public void exit(int status) {}

  public void halt(int status) {}

  public Path classpathFolder(String folder) {
    return null;
  }

  public List<String> listResources(String folder) {
    return List.of();
  }

  public Object codeLocation(Class<?> type) {
    return null;
  }
}
