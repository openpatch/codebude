package org.openpatch.scratch.play;

import org.openpatch.scratch.internal.platform.AudioDevice;

/** Sound through Web Audio. */
final class PlayAudio implements AudioDevice {
  static native boolean open();
  static native int buffer(byte[] samples, int channels, int bits, int sampleRate);
  static native void freeBuffer(int buffer);
  static native int source();
  static native void freeSource(int source);
  static native void start(int source, int buffer, float gain, boolean loop);
  static native void end(int source);
  static native boolean playing(int source);
  static native void gain(int source, float gain);

  public int createBuffer(byte[] samples, int channels, int bits, int sampleRate) {
    return buffer(samples, channels, bits, sampleRate);
  }

  public void deleteBuffer(int buffer) {
    freeBuffer(buffer);
  }

  public int createSource() {
    return source();
  }

  public void deleteSource(int source) {
    freeSource(source);
  }

  public void play(int source, int buffer, float gain, boolean loop) {
    start(source, buffer, gain, loop);
  }

  public void stop(int source) {
    end(source);
  }

  public boolean isPlaying(int source) {
    return playing(source);
  }

  public void setGain(int source, float gain) {
    gain(source, gain);
  }

  public void close() {}
}
