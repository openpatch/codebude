"""Runs a program: output, input, pauses, the debugger, the objects that exist, and the files it writes."""
import builtins
import io
import json
import os
import signal
import sys
import time
import traceback
import types

import _codebude
from pyodide.ffi import can_run_sync, run_sync

ROOT = "/project"
HERE = ROOT + "/"
main = None


def short(path):
    return path[len(HERE):] if path.startswith(HERE) else path


# ---- output and input

class Out(io.TextIOBase):
    encoding = "utf-8"
    errors = "strict"

    def __init__(self, kind):
        self.kind = kind

    def writable(self):
        return True

    def write(self, text):
        if not isinstance(text, str):
            raise TypeError(f"write() argument must be str, not {type(text).__name__}")
        _codebude.write(self.kind, text)
        return len(text)


def read_line():
    save_files()
    if not can_run_sync():
        raise RuntimeError("input() cannot wait here: this browser is too old for it")
    line = run_sync(_codebude.ask())
    debugger.wake(sys._getframe(1))
    return line


def ask(prompt="", /):
    """Read a line that is typed into the console."""
    if prompt is not None and str(prompt):
        sys.stdout.write(str(prompt))
    line = read_line()
    if line is None:
        raise EOFError("EOF when reading a line")
    return line


class In(io.TextIOBase):
    encoding = "utf-8"
    rest = ""

    def readable(self):
        return True

    def readline(self, size=-1):
        if not self.rest:
            line = read_line()
            if line is None:
                return ""
            self.rest = line + "\n"
        line, self.rest = (self.rest, "") if size is None or size < 0 else (self.rest[:size], self.rest[size:])
        return line

    def read(self, size=-1):
        text = ""
        while size is None or size < 0 or len(text) < size:
            line = self.readline()
            if not line:
                break
            text += line
        return text


# ---- time

real_sleep = time.sleep


def wait(seconds):
    """Wait without stopping the page. Ends early only to pause."""
    end = time.monotonic() + max(0, seconds)
    if not can_run_sync():
        return real_sleep(max(0, seconds))
    while True:
        run_sync(_codebude.wait(max(0, (end - time.monotonic()) * 1000)))
        debugger.wake(sys._getframe(1))
        if time.monotonic() >= end - 0.0005 or debugger.step:
            return


def sleep(seconds, /):
    if seconds < 0:
        raise ValueError("sleep length must be non-negative")
    save_files()
    wait(seconds)


is_breathing = False


def breathe(number, frame):
    """Comes every few milliseconds while a program computes, so that keys, stop and pause arrive."""
    global is_breathing
    if is_breathing or not can_run_sync():
        return
    is_breathing = True
    try:
        run_sync(_codebude.turn())
    except SystemError:
        pass  # just now, the page called Python: it is short, and nothing has to wait
    finally:
        is_breathing = False
    debugger.wake(frame)


# ---- what values look like

def look(value, limit=200):
    try:
        text = repr(value)
    except Exception as e:
        text = f"<{type(value).__name__}: {type(e).__name__}>"
    return text if len(text) <= limit else text[:limit] + " …"


HIDDEN = (types.ModuleType, types.FunctionType, types.BuiltinFunctionType, type, types.MethodType)


def variables(frame):
    return [{"name": n, "text": look(v)} for n, v in list(frame.f_locals.items())
            if not n.startswith("__") and not n.startswith("_codebude") and not isinstance(v, HIDDEN)]


# ---- the debugger

class Debugger:
    def __init__(self):
        self.lines = {}
        self.step = None
        self.depth = 0
        self.frames = []
        self.is_on = False
        self.is_stale = False

    def wake(self, frame):
        """Lines that were switched off are looked at again, also in loops that are running: Python itself would only do so at the next call."""
        if not self.is_stale:
            return
        self.is_stale = False
        events = sys.monitoring
        events.restart_events()
        while frame:
            code = frame.f_code
            if code.co_filename.startswith(HERE):
                events.set_local_events(events.DEBUGGER_ID, code, events.events.NO_EVENTS if events.get_local_events(events.DEBUGGER_ID, code) else events.events.LINE)
            frame = frame.f_back

    def begin(self, lines):
        self.lines = {HERE + p: set(n) for p, n in lines.items()}
        events = sys.monitoring
        events.use_tool_id(events.DEBUGGER_ID, "codebude")
        events.register_callback(events.DEBUGGER_ID, events.events.LINE, self.line)
        events.set_events(events.DEBUGGER_ID, events.events.LINE)
        self.is_on = True

    def change(self, lines):
        self.lines = {HERE + p: set(n) for p, n in json.loads(lines).items()}
        self.is_stale = self.is_on

    def pause(self):
        """Stop at the next line of the program."""
        if not self.frames:
            self.step = "into"
            self.is_stale = self.is_on

    def line(self, code, number):
        name = code.co_filename
        # lines that nobody waits for cost nothing from now on
        if not name.startswith(HERE):
            return sys.monitoring.DISABLE
        if self.step:
            if self.step != "into":
                depth, frame = 0, sys._getframe(1)
                while frame:
                    depth, frame = depth + 1, frame.f_back
                if depth > self.depth or self.step == "out" and depth == self.depth:
                    if number not in self.lines.get(name, ()):
                        return None
        elif number not in self.lines.get(name, ()):
            return sys.monitoring.DISABLE
        if can_run_sync():
            self.stop(sys._getframe(1))

    def state(self):
        return json.dumps([{
            "name": f.f_code.co_name if f.f_code.co_name != "<module>" else short(f.f_code.co_filename),
            "file": short(f.f_code.co_filename), "line": f.f_lineno, "variables": variables(f)} for f in self.frames])

    def stop(self, frame):
        depth, f = 0, frame
        while f:
            if f.f_code.co_filename.startswith(HERE):
                self.frames.append(f)
            depth, f = depth + 1, f.f_back
        save_files()
        _codebude.paused(self.state())
        try:
            step = run_sync(_codebude.resumed())
        finally:
            self.frames = []
        self.step, self.depth = step or None, depth
        self.is_stale = True
        self.wake(frame)

    def set(self, call, name, text):
        """Give a variable another value while the program is paused."""
        frame = self.frames[call]
        try:
            value = eval(text, frame.f_globals, frame.f_locals)
        except Exception:
            try:
                value = text if isinstance(frame.f_locals.get(name), str) else None
            except Exception:
                value = None
            if value is None:
                return self.state()
        frame.f_locals[name] = value
        return self.state()


debugger = Debugger()


# ---- the objects of the program's own classes

def objects(most=60):
    is_own = lambda v: (getattr(sys.modules.get(type(v).__module__), "__file__", None) or "").startswith(HERE)
    found, names, queue = {}, {}, []

    def reach(value, name=None, deep=0):
        """The own objects in a value, also inside lists and dicts."""
        if is_own(value) and not isinstance(value, type):
            if id(value) not in found:
                if len(found) >= most:
                    return []
                found[id(value)] = value
                queue.append(value)
            if name:
                names.setdefault(id(value), name)
            return [value]
        if deep < 3 and isinstance(value, (list, tuple, set, frozenset)):
            return [o for v in list(value)[:200] for o in reach(v, None, deep + 1)]
        if deep < 3 and isinstance(value, dict):
            return [o for v in list(value.values())[:200] for o in reach(v, None, deep + 1)]
        return []

    places = [dict(f.f_locals) for f in debugger.frames]
    if main:
        places.append(main.__dict__)
    for place in places:
        for name, value in list(place.items()):
            if not name.startswith("__"):
                reach(value, name)
    out = []
    while queue:
        o = queue.pop(0)
        try:
            values = dict(vars(o))
        except TypeError:
            values = {n: getattr(o, n) for c in type(o).__mro__ for n in getattr(c, "__slots__", ()) if hasattr(o, n)}
        plain, references = [], []
        for name, value in values.items():
            if name.startswith("_") and name.endswith("__"):
                continue
            others = reach(value)
            references += [{"name": name, "target": id(v)} for v in others]
            if not others:
                plain.append({"name": name, "text": look(value, 40)})
        out.append({"id": id(o), "name": names.get(id(o)), "className": type(o).__qualname__, "values": plain, "inherited": [], "references": references})
    return json.dumps({"objects": out, "more": len(found) >= most})


# ---- files

known = {}


def scan():
    found = {}
    for folder, folders, files in os.walk(ROOT):
        folders[:] = [f for f in folders if f != "__pycache__"]
        for name in files:
            path = os.path.join(folder, name)
            try:
                s = os.stat(path)
            except OSError:
                continue
            found[path] = (s.st_mtime_ns, s.st_size)
            if len(found) > 2000:
                return found
    return found


last_save = 0


def save_files(now=False):
    """Hand over what the program has written."""
    global known, last_save
    if not now and time.monotonic() - last_save < 1:
        return
    last_save = time.monotonic()
    found = scan()
    for path, state in found.items():
        if known.get(path) != state:
            with open(path, "rb") as f:
                _codebude.file(short(path), f.read())
    for path in known:
        if path not in found:
            _codebude.file(short(path), None)
    known = found


# ---- errors

def describe(error):
    """What went wrong, with the places in the program, the innermost first."""
    stack = []
    if isinstance(error, SyntaxError) and (error.filename or "").startswith(HERE):
        stack.append({"name": short(error.filename), "file": short(error.filename), "line": error.lineno or 1})
    for f, line in reversed(list(traceback.walk_tb(error.__traceback__))):
        if f.f_code.co_filename.startswith(HERE):
            name = f.f_code.co_name
            stack.append({"name": name if name != "<module>" else short(f.f_code.co_filename), "file": short(f.f_code.co_filename), "line": line})
    if isinstance(error, SyntaxError):
        text = f"{type(error).__name__}: {error.msg}"
    else:
        text = "".join(traceback.format_exception_only(error)).strip()
    return {"kind": type(error).__name__, "message": text[:4000], "stack": stack[:100]}


# ---- a run

def prepare(job):
    global known
    sys.stdout, sys.stderr, sys.stdin = Out("out"), Out("err"), In()
    builtins.input = ask
    time.sleep = sleep
    signal.signal(10, breathe)
    folder = os.path.dirname(HERE + (job.get("main") or "main.py"))
    os.chdir(folder)
    sys.path[:0] = [folder] if folder == ROOT else [folder, ROOT]
    known = scan()
    if "pygame" in job["uses"]:
        import codebude_pygame
        codebude_pygame.prepare()
    if "matplotlib" in job["uses"]:
        os.environ["MPLBACKEND"] = "module://codebude_plot"
    debugger.begin(job["breakpoints"])


def finish():
    """After the last line: windows go on, files are kept."""
    turtle = sys.modules.get("turtle")
    if turtle and turtle.Turtle._screen:
        turtle.mainloop()


def run(text):
    global main
    job, state, error = json.loads(text), "finished", None
    path = HERE + (job.get("main") or "")
    try:
        prepare(job)
        if job["tests"]:
            import codebude_tests
            codebude_tests.run(job["tests"], job["isGerman"])
        else:
            main = types.ModuleType("__main__")
            main.__file__ = path
            sys.modules["__main__"] = main
            sys.argv = [path]
            with open(path, encoding="utf-8") as f:
                code = compile(f.read(), path, "exec", dont_inherit=True)
            exec(code, main.__dict__)
            finish()
    except SystemExit as e:
        if e.code is not None and not isinstance(e.code, int):
            sys.stderr.write(f"{e.code}\n")
    except BaseException as e:
        state, error = "error", describe(e)
    try:
        if debugger.is_on:
            sys.monitoring.set_events(sys.monitoring.DEBUGGER_ID, 0)
        save_files(True)
    except Exception as e:
        print(e, file=sys.stderr)
    return json.dumps({"state": state, "error": error})
