"""Parametric L-bracket. Compatible with the CAD skill step generation script."""
from build123d import *

W = 80.0   # width (extrusion length)
D = 60.0   # base depth
H = 50.0   # flange height
T = 8.0    # thickness


def gen_step():
    with BuildPart() as bracket:
        # L-profile on XY plane, extruded along Z
        with BuildSketch():
            with BuildLine():
                profile = Polyline((0, 0), (D, 0), (D, T), (T, T), (T, H))
                profile += Line((T, H), (0, H))
                profile += Line((0, H), (0, 0))
            make_face()
        extrude(amount=W)

        # Mounting holes through base plate
        with BuildSketch(Plane.XY.offset(T)):
            with GridLocations(40, 20, 2, 2):
                Circle(3.5)
        extrude(amount=-(T + 5), mode=Mode.SUBTRACT)

    return bracket.part
