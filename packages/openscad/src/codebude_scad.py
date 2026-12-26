# Runs a PythonSCAD project: tells the IDE which values it asks for and where a mistake is. A line for the IDE begins with \x01.
import json, os, sys, traceback
import _openscad

HERE = "/project"


def _tell(**what):
    print("\x01" + json.dumps(what), flush=True)


def _name(path):
    return os.path.relpath(os.path.join(HERE, path), HERE)


def _limits(limits, step):
    if isinstance(limits, range):
        last = limits[-1] if len(limits) else limits.start
        return {"min": limits.start, "max": last, "step": step or limits.step}
    found = dict(zip(("min", "max", "step"), limits or ()))
    if step:
        found["step"] = step
    return {k: v for k, v in found.items() if v is not None}


def _asked(real, given, place):
    def ask(name, default, description=None, group=None, range=None, step=None, max_length=None, options=None):
        more = {"description": description, "group": group, "range": range, "step": step, "max_length": max_length, "options": options}
        value = real(name, default, **{k: v for k, v in more.items() if v is not None})
        kind = type(default)
        about = {"name": name, "caption": description, "group": group or "Parameters", "initial": default, "type": "boolean" if kind is bool else "number" if kind in (int, float) else "string"}
        if kind in (int, float) or isinstance(default, (list, tuple)):
            about |= _limits(range, step)
            if kind is int:
                about.setdefault("step", 1)
        if max_length:
            about["maxLength"] = max_length
        if options:
            about["options"] = [{"name": str(options[o] if isinstance(options, dict) else o), "value": o} for o in options]
        _tell(value=about)
        if name in given:
            value = kind(given[name]) if kind in (int, float, bool, str) else given[name]
        if place is not None:
            place[name] = value
        return value

    return ask


def run(place):
    with open("/start.json", encoding="utf-8") as f:
        start = json.load(f)
    given, main = start["given"], start["main"]
    # before anybody imports them from there
    _openscad.add_parameter = _asked(_openscad.add_parameter, given, place)
    if hasattr(_openscad, "_register_parameter"):
        _openscad._register_parameter = _asked(_openscad._register_parameter, given, None)
    sys.path.insert(0, HERE)
    place["__file__"] = main
    try:
        with open(main, encoding="utf-8") as f:
            source = f.read()
        exec(compile(source, main, "exec"), place)
    except SystemExit:
        pass
    except SyntaxError as e:
        _tell(error=e.msg, kind="syntax", file=_name(e.filename or main), line=e.lineno or 1, column=e.offset or 1)
    except BaseException as e:
        own = [f for f in traceback.extract_tb(e.__traceback__) if not f.filename.startswith(("<", "/usr/")) and f.name != "run"]
        at = own[-1] if own else None
        _tell(error="".join(traceback.format_exception_only(e)).strip(), kind="crash", file=_name(at.filename) if at else main, line=at.lineno if at else 1, column=(at.colno or 0) + 1 if at else 1)
