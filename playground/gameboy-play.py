# Used by gameboy-test.mjs: runs its .gb files in PyBoy and prints what was wrong, and how many apples the snake got.
import json
import sys
from collections import deque

from pyboy import PyBoy

folder = sys.argv[1]
with open(folder + "/all.json") as f:
    wanted = json.load(f)
SHADES = [3, 0, 1, 0, 2, 0, 1, 1, 1, 2, 0, 2, 2, 0, 1, 2]  # as in player.asm


def start(name):
    game = PyBoy(f"{folder}/{name}.gb", window="null", sound_emulated=False)
    game.set_emulation_speed(0)
    return game


def cells(game, first, count):
    data = game.memory[0xC000 + 2 * first:0xC000 + 2 * (first + count)]
    return [data[i] | data[i + 1] << 8 for i in range(0, 2 * count, 2)]


wrong = []
for i, want in enumerate(wanted["all"]):
    game = start(i)
    game.tick(450, True)
    memory = cells(game, 0, 4096)
    wrong += [[i, "cell", n, want["memory"][n], memory[n]] for n in range(4096) if memory[n] != want["memory"][n]][:3]
    picture = game.screen.ndarray
    tones = sorted({int(t) for t in picture[:, :, 0].flat}, reverse=True)
    # a picture need not have all four shades; white and black are also around it and in the text
    used = sorted({SHADES[value & 15] for value in want["memory"][2048:3072]} | {0} | ({3} if want["text"] else set()))
    if len(tones) != len(used):
        wrong.append([i, "shades", tones])
    else:
        for n in range(1024):
            x, y = n % 32, n // 32
            dots = picture[4 * y:4 * y + 4, 16 + 4 * x:20 + 4 * x, 0]
            if (dots != tones[used.index(SHADES[want["memory"][2048 + n] & 15])]).any():
                wrong.append([i, "pixel", x, y])
                break
    rows = ["".join(chr(t - 96) for t in game.memory[0x9800 + 32 * r:0x9800 + 32 * r + 20]).rstrip() for r in (16, 17)]
    if [r for r in rows if r] != want["text"]:
        wrong.append([i, "text", want["text"], rows])
    game.stop(save=False)

# Snake: always on the shortest way to the apple (2), not through anything else
names, game = wanted["names"], start("snake")
last = held = None
score = 0
for _ in range(5000):
    game.tick(1, False)
    head = cells(game, names["head"], 1)[0]
    if head == last or not 2048 <= head < 3072:
        continue
    screen = cells(game, 2048, 1024)
    if last is None and 2 not in screen:
        continue  # the wall is not ready yet
    last, score = head, cells(game, names["score"], 1)[0]
    step = cells(game, names["step"], 1)[0]
    back, begin = -(step - 65536 if step > 32767 else step), head - 2048
    came, line, turn = {begin: None}, deque([begin]), None
    while line and turn is None:
        at = line.popleft()
        for d in (1, -1, 32, -32):
            to = at + d
            if to in came or at == begin and d == back or screen[to] not in (0, 2):
                continue
            came[to] = (at, d)
            line.append(to)
            if screen[to] == 2:
                while came[to]:
                    to, turn = came[to]
                break
    if turn is None:
        turn = next((d for d in (1, -1, 32, -32) if d != back and screen[begin + d] == 0), None)
    if held:
        game.button_release(held)
    held = {1: "right", -1: "left", 32: "down", -32: "up"}.get(turn)
    if held:
        game.button_press(held)
game.stop(save=False)
print(json.dumps({"wrong": wrong[:20], "score": score}))
