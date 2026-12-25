/* Runs programs for the EV3 with LEGO's own interpreter, unchanged, on a PC. Motors, sensors and display only write down what they are told.
   Not part of Codebude: it needs the firmware's source (GPL 2 or later), see lego.sh. */
#define main lego_main
#include "lms2012.c"
#undef main
#define P(t) (*(t *)PrimParPointer())
static int reads, lines;
static void end(const char *why) { printf("%s\n", why); fflush(stdout); _exit(0); }
static void count(void) { if (++lines >= 400) end("..."); }
#define LOG(...) (printf(__VA_ARGS__), count())
/* what a sensor measures: the same numbers as in ev3-test.mjs */
static float measured(int port, int mode) { if (++reads > 3000) end("..."); return port == 3 ? NAN : (float)((reads * 7 + port * 13 + mode * 5) % 23) * (mode == 2 ? 0.25f : 1.5f); }
void cInputDevice(void) { int cmd = P(DATA8); P(DATA8); int port = P(DATA8), type = P(DATA8), mode = P(DATA8), n = P(DATA8); if (cmd != 29 || type || n != 1) end("bad INPUT_DEVICE"); P(DATAF) = measured(port, mode); }
void cOutputStop(void) { P(DATA8); int n = P(DATA8), b = P(DATA8); LOG("stop %d %d\n", n, b); }
void cOutputSpeed(void) { P(DATA8); int n = P(DATA8), v = P(DATA8); LOG("speed %d %d\n", n, v); }
void cOutputStart(void) { P(DATA8); int n = P(DATA8); LOG("start %d\n", n); }
void cOutputReady(void) { P(DATA8); int n = P(DATA8); LOG("ready %d\n", n); }
void cOutputRead(void) { P(DATA8); int n = P(DATA8); P(DATA8) = n * 11 - 9; P(DATA32) = 0; }
void cOutputClrCount(void) { P(DATA8); int n = P(DATA8); LOG("reset %d\n", n); }
void cOutputGetCount(void) { P(DATA8); int n = P(DATA8); P(DATA32) = n * 1000 - 700; }
static void speed3(const char *what) { P(DATA8); int n = P(DATA8), v = P(DATA8), a = P(DATA32), b = P(DATA32), c = P(DATA32), k = P(DATA8); LOG("%s %d %d %d %d\n", what, n, v, a + b + c, k); }
void cOutputStepSpeed(void) { speed3("turn"); }
void cOutputTimeSpeed(void) { speed3("time"); }
static void pair(int t) { P(DATA8); int n = P(DATA8), v = P(DATA8), turn = P(DATA16), a = P(DATA32), k = P(DATA8); LOG("together %d %d %d %d %d %d\n", n, v, turn, a, t, k); }
void cOutputStepSync(void) { pair(0); }
void cOutputTimeSync(void) { pair(1); }
void cUiWrite(void) { int c = P(DATA8), v = P(DATA8); if (c != 27) end("bad UI_WRITE"); LOG("light %d\n", v); }
void cUiButton(void) { int c = P(DATA8), b = P(DATA8); if (c != 9) end("bad UI_BUTTON"); if (++reads > 3000) end("..."); P(DATA8) = (reads + b) % 3 == 0; }
void cUiDraw(void) {
  int c = P(DATA8);
  if (c == 0) LOG("update\n");
  else if (c == 5) { int col = P(DATA8), x = P(DATA16), y = P(DATA16); char *s = PrimParPointer(); LOG("text %d %d %d %s\n", col, x, y, s); }
  else if (c == 9) { int col = P(DATA8), x = P(DATA16), y = P(DATA16), w = P(DATA16), h = P(DATA16); LOG("fill %d %d %d %d %d\n", col, x, y, w, h); }
  else if (c == 19) { int col = P(DATA8), y = P(DATA16), h = P(DATA16); LOG("fill %d 0 %d 178 %d\n", col, y, h ? h : 128 - y); }
  else if (c == 17 || c == 18) P(DATA8);
  else end("bad UI_DRAW");
}
void cSoundEntry(void) { int c = P(DATA8); if (c == 1) { int v = P(DATA8), f = P(DATA16), d = P(DATA16); LOG("tone %d %d %d\n", v, f, d); } else LOG("silence\n"); }
void cSoundReady(void) { }
void cComUpdate(void) { } RESULT cSoundUpdate(void) { return OK; } void cInputUpdate(UWORD t) { } void cUiUpdate(UWORD t) { }
RESULT cMemoryOpen(PRGID p, GBINDEX n, void **m) { *m = calloc(1, n + 64); return OK; }
RESULT cMemoryClose(PRGID p) { return OK; } RESULT cComOpen(void) { return OK; } RESULT cComClose(void) { return OK; } RESULT cSoundOpen(void) { return OK; } RESULT cSoundClose(void) { return OK; }
RESULT cUiOpen(void) { return OK; } RESULT cUiClose(void) { return OK; } RESULT cInputOpen(void) { return OK; } RESULT cInputClose(void) { return OK; } RESULT cOutputOpen(void) { return OK; } RESULT cOutputClose(void) { return OK; }
int main(int c, char **v) {
  static UBYTE image[65536];
  FILE *f = fopen(v[1], "rb");
  fread(image, 1, sizeof image, f);
  for (int i = 0; i < PRIMDISPATHTABLE_SIZE; i++) if (!PrimDispatchTabel[i]) PrimDispatchTabel[i] = &Error;
  VMInstance.pAnalog = &VMInstance.Analog;
  for (int i = 0; i < MAX_PROGRAMS; i++) VMInstance.Program[i].Status = STOPPED;
  cValidateInit();
  VMInstance.ProgramId = USER_SLOT;
  if (ProgramReset(USER_SLOT, image, NULL, 0) != OK) end("refused");
  UBYTE again = 0;
  clock_t start = clock();
  while (VMInstance.Program[USER_SLOT].Status != STOPPED && mSchedCtrl(&again) == OK) if (clock() - start > CLOCKS_PER_SEC * 3 / 10) end("...");
  end("over");
}
