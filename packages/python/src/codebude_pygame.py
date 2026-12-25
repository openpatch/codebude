"""pygame in a worker: its window is the stage, waiting lets keys and mouse arrive, sounds are played by the page."""
import io
import os
import time

import _codebude


def prepare():
    os.environ["SDL_AUDIODRIVER"] = "dummy"
    os.environ.setdefault("PYGAME_HIDE_SUPPORT_PROMPT", "1")
    import pygame
    from codebude_run import wait

    class Clock:
        def __init__(self):
            self.last, self.times, self.spent, self.raw = time.monotonic(), [], 0, 0

        def tick(self, framerate=0):
            begin = self.last
            self.raw = round((time.monotonic() - begin) * 1000)
            # also without a limit, a frame ends here: otherwise no key would ever arrive
            wait(max(0.0, begin + 1 / framerate - time.monotonic()) if framerate else 0)
            self.last = time.monotonic()
            self.spent = round((self.last - begin) * 1000)
            self.times = [*self.times[-9:], self.last - begin]
            return self.spent

        tick_busy_loop = tick

        def get_time(self):
            return self.spent

        def get_rawtime(self):
            return self.raw

        def get_fps(self):
            return len(self.times) / sum(self.times) if len(self.times) > 9 and sum(self.times) else 0.0

    def delay(milliseconds):
        begin = time.monotonic()
        wait(milliseconds / 1000)
        return round((time.monotonic() - begin) * 1000)

    pygame.time.Clock = Clock
    pygame.time.wait = pygame.time.delay = delay
    get_event, last = pygame.event.get, [0.0]

    def poll(*args, **options):
        # a game without a clock would never let the page draw
        if time.monotonic() - last[0] > 0.015:
            last[0] = time.monotonic()
            wait(0)
        return get_event(*args, **options)

    def wait_event(timeout=0):
        end = time.monotonic() + timeout / 1000 if timeout else None
        while True:
            event = pygame.event.poll()
            if event.type != pygame.NOEVENT or end and time.monotonic() >= end:
                return event
            wait(0.01)

    pygame.event.get, pygame.event.wait = poll, wait_event
    pygame.mixer = pygame.mixer_music = None
    import sys
    sys.modules["pygame.mixer"] = pygame.mixer = Mixer("pygame.mixer")
    sys.modules["pygame.mixer.music"] = sys.modules["pygame.mixer_music"] = pygame.mixer.music = Music()


numbers = iter(range(1, 1 << 30))


def read(source):
    if hasattr(source, "read"):
        return source.read()
    if isinstance(source, (bytes, bytearray)):
        return bytes(source)
    with open(source, "rb") as f:
        return f.read()


class Channel:
    def __init__(self, sound=None):
        self.sound = sound

    def play(self, sound, loops=0, maxtime=0, fade_ms=0):
        self.sound = sound
        sound.play(loops)

    def stop(self):
        if self.sound:
            self.sound.stop()

    fadeout = lambda self, ms: self.stop()

    def pause(self):
        if self.sound:
            _codebude.sound("pause", self.sound.id, None, 0)

    def unpause(self):
        if self.sound:
            _codebude.sound("resume", self.sound.id, None, 0)

    def set_volume(self, volume, right=None):
        if self.sound:
            self.sound.set_volume(volume)

    def get_volume(self):
        return self.sound.volume if self.sound else 1.0

    def get_sound(self):
        return self.sound

    def get_busy(self):
        return bool(self.sound and _codebude.is_playing(self.sound.id))


class Sound:
    def __init__(self, file=None, buffer=None):
        self.id, self.volume = next(numbers), 1.0
        _codebude.sound("load", self.id, read(buffer if file is None else file), 0)

    def play(self, loops=0, maxtime=0, fade_ms=0):
        _codebude.sound("play", self.id, None, loops)
        return Channel(self)

    def stop(self):
        _codebude.sound("stop", self.id, None, 0)

    def fadeout(self, ms):
        self.stop()

    def set_volume(self, volume):
        self.volume = min(1.0, max(0.0, volume))
        _codebude.sound("volume", self.id, None, self.volume)

    def get_volume(self):
        return self.volume

    def get_num_channels(self):
        return int(_codebude.is_playing(self.id))

    def get_length(self):
        return float(_codebude.length_of(self.id))


class Mixer(type(os)):
    Sound, Channel = Sound, Channel

    init = pre_init = quit = set_num_channels = set_reserved = lambda self, *a, **o: None
    stop = pause = unpause = fadeout = lambda self, *a: _codebude.sound("silence", 0, None, 0)

    def get_init(self):
        return (44100, -16, 2)

    def get_num_channels(self):
        return 8

    def find_channel(self, force=False):
        return Channel()

    def get_busy(self):
        return bool(_codebude.is_playing(0))


class Music:
    __name__ = "pygame.mixer.music"
    sound, volume = None, 1.0

    def load(self, file, namehint=""):
        self.stop()
        self.sound = Sound(file)
        self.sound.set_volume(self.volume)

    def play(self, loops=0, start=0.0, fade_ms=0):
        if self.sound:
            self.sound.play(loops)

    def stop(self):
        if self.sound:
            self.sound.stop()

    def unload(self):
        self.stop()
        self.sound = None

    def fadeout(self, ms):
        self.stop()

    def pause(self):
        Channel(self.sound).pause()

    def unpause(self):
        Channel(self.sound).unpause()

    def rewind(self):
        if self.sound:
            self.sound.play()

    def set_volume(self, volume):
        self.volume = volume
        if self.sound:
            self.sound.set_volume(volume)

    def get_volume(self):
        return self.volume

    def get_busy(self):
        return Channel(self.sound).get_busy()

    def get_pos(self):
        return -1

    def set_endevent(self, *a):
        pass

    queue = lambda self, *a: None
