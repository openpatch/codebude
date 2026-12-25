"""matplotlib: plt.show() puts the figures on the stage."""
import io

import _codebude
from matplotlib.backend_bases import Gcf
from matplotlib.backends.backend_agg import FigureCanvasAgg as FigureCanvas, FigureManagerBase as FigureManager  # noqa: F401


def draw(figure):
    out = io.BytesIO()
    figure.savefig(out, format="png", dpi=figure.dpi)
    _codebude.picture(out.getvalue())


def show(*args, **options):
    for manager in Gcf.get_all_fig_managers():
        draw(manager.canvas.figure)
    Gcf.destroy_all()


def draw_if_interactive():
    pass


FigureCanvas.manager_class = FigureManager
