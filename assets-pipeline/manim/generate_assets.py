"""
Manim build-time mathematical SVG generator for «It’s tiiime».

Generates precision mathematical vector assets into public/assets/manim/:
  1. fourier-star.svg      — Polar Fourier 5-pointed star / snowflake crest
  2. derangement-cycle.svg — Cyclic permutation graph (n=7 Secret Santa cycle)
  3. favicon.svg           — Compact golden Fourier star icon on #05060A

When Manim CE (`manim`) is installed in Python, scenes can also be rendered
using Manim's VMobject / Geometry classes; otherwise the exact same parametric
equations emit clean lightweight SVGs directly with zero external runtime deps.
"""

from __future__ import annotations

import math
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parents[2] / "public" / "assets" / "manim"

try:
    import manim as mn  # type: ignore

    HAS_MANIM = True
except ImportError:
    HAS_MANIM = False


if HAS_MANIM:

    class FourierStarScene(mn.Scene):  # pragma: no cover - optional Manim CE render
        def construct(self) -> None:
            pts = []
            steps = 360
            for i in range(steps):
                theta = (2 * math.pi * i) / steps
                r = 2.1 + 0.85 * math.cos(5 * theta) + 0.28 * math.cos(10 * theta) + 0.10 * math.cos(15 * theta)
                pts.append([r * math.cos(theta), r * math.sin(theta), 0.0])
            star = mn.Polygon(*pts, color="#F5C869", stroke_width=3)
            self.add(star)

    class DerangementCycleScene(mn.Scene):  # pragma: no cover - optional Manim CE render
        def construct(self) -> None:
            n = 7
            radius = 2.3
            nodes = [
                mn.Dot([radius * math.cos(2 * math.pi * k / n), radius * math.sin(2 * math.pi * k / n), 0], color="#F5C869")
                for k in range(n)
            ]
            self.add(*nodes)


def build_fourier_star_svg() -> str:
    """Polar Fourier 5-pointed star + harmonic inner geometry."""
    cx, cy = 120.0, 120.0
    steps = 360
    outer_pts: list[str] = []
    inner_pts: list[str] = []

    for i in range(steps):
        theta = (2.0 * math.pi * i) / steps - math.pi / 2.0
        # 5-fold Fourier harmonic star contour
        r_outer = (
            58.0
            + 26.0 * math.cos(5.0 * (theta + math.pi / 2.0))
            + 9.5 * math.cos(10.0 * (theta + math.pi / 2.0))
            + 3.5 * math.cos(15.0 * (theta + math.pi / 2.0))
        )
        r_inner = 26.0 + 7.5 * math.cos(5.0 * (theta + math.pi / 2.0 + math.pi / 5.0))
        x1 = cx + r_outer * math.cos(theta)
        y1 = cy + r_outer * math.sin(theta)
        x2 = cx + r_inner * math.cos(theta)
        y2 = cy + r_inner * math.sin(theta)
        cmd = "M" if i == 0 else "L"
        outer_pts.append(f"{cmd}{x1:.2f},{y1:.2f}")
        inner_pts.append(f"{cmd}{x2:.2f},{y2:.2f}")

    outer_d = " ".join(outer_pts) + " Z"
    inner_d = " ".join(inner_pts) + " Z"

    # 10 radial rays aligned with 5 primary peaks and 5 minor valleys
    rays: list[str] = []
    for k in range(10):
        angle = -math.pi / 2.0 + (k * math.pi) / 5.0
        r_start = 12.0 if k % 2 == 0 else 16.0
        r_end = 104.0 if k % 2 == 0 else 68.0
        x1 = cx + r_start * math.cos(angle)
        y1 = cy + r_start * math.sin(angle)
        x2 = cx + r_end * math.cos(angle)
        y2 = cy + r_end * math.sin(angle)
        opacity = "0.72" if k % 2 == 0 else "0.35"
        width = "1.35" if k % 2 == 0 else "0.85"
        rays.append(
            f'  <line x1="{x1:.2f}" y1="{y1:.2f}" x2="{x2:.2f}" y2="{y2:.2f}" '
            f'stroke="#F5C869" stroke-width="{width}" stroke-opacity="{opacity}" stroke-linecap="round"/>'
        )

    # Small harmonic tip nodes
    nodes: list[str] = []
    for k in range(5):
        angle = -math.pi / 2.0 + (2.0 * math.pi * k) / 5.0
        nx = cx + 97.0 * math.cos(angle)
        ny = cy + 97.0 * math.sin(angle)
        nodes.append(
            f'  <circle cx="{nx:.2f}" cy="{ny:.2f}" r="2.2" fill="#F5C869" fill-opacity="0.9"/>'
        )

    return "\n".join(
        [
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" fill="none">',
            '  <circle cx="120" cy="120" r="96" stroke="#F5C869" stroke-width="0.75" stroke-opacity="0.22" stroke-dasharray="3 5"/>',
            '  <circle cx="120" cy="120" r="64" stroke="#F5C869" stroke-width="0.75" stroke-opacity="0.28"/>',
            *rays,
            f'  <path d="{outer_d}" stroke="#F5C869" stroke-width="2" stroke-linejoin="round" fill="#F5C869" fill-opacity="0.06"/>',
            f'  <path d="{inner_d}" stroke="#F5C869" stroke-width="1.15" stroke-opacity="0.62" stroke-linejoin="round"/>',
            '  <circle cx="120" cy="120" r="5" fill="#F5C869" fill-opacity="0.95"/>',
            *nodes,
            "</svg>",
            "",
        ]
    )


def build_derangement_cycle_svg() -> str:
    """Minimalist 7-node circular cyclic permutation graph (Secret Santa cycle)."""
    cx, cy = 140.0, 140.0
    r = 96.0
    n = 7
    order = [0, 2, 4, 6, 1, 3, 5]  # single Hamiltonian 7-cycle (coprime step +2 mod 7)

    coords: list[tuple[float, float]] = []
    for k in range(n):
        ang = -math.pi / 2.0 + (2.0 * math.pi * k) / n
        coords.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))

    edges: list[str] = []
    for idx in range(n):
        a = order[idx]
        b = order[(idx + 1) % n]
        ax, ay = coords[a]
        bx, by = coords[b]

        # Shorten start/end slightly for node clearance and pull quadratic curve gently toward center
        dx, dy = bx - ax, by - ay
        dist = math.hypot(dx, dy)
        ux, uy = dx / dist, dy / dist
        sx, sy = ax + ux * 11.0, ay + uy * 11.0
        ex, ey = bx - ux * 13.0, by - uy * 13.0

        mx = (sx + ex) * 0.5
        my = (sy + ey) * 0.5
        qx = mx * 0.72 + cx * 0.28
        qy = my * 0.72 + cy * 0.28

        edges.append(
            f'  <path d="M{sx:.2f},{sy:.2f} Q{qx:.2f},{qy:.2f} {ex:.2f},{ey:.2f}" '
            f'stroke="#F5C869" stroke-width="1.35" stroke-opacity="0.58" marker-end="url(#santa-arrow)"/>'
        )

    nodes: list[str] = []
    for k, (nx, ny) in enumerate(coords):
        ring_opacity = "0.85" if k == 0 else "0.62"
        nodes.append(
            f'  <circle cx="{nx:.2f}" cy="{ny:.2f}" r="6.2" fill="#05060A" stroke="#F5C869" stroke-width="1.6" stroke-opacity="{ring_opacity}"/>'
        )
        nodes.append(
            f'  <circle cx="{nx:.2f}" cy="{ny:.2f}" r="2.1" fill="#F5C869" fill-opacity="0.9"/>'
        )

    return "\n".join(
        [
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 280" fill="none">',
            "  <defs>",
            '    <marker id="santa-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">',
            '      <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#F5C869" fill-opacity="0.82"/>',
            "    </marker>",
            "  </defs>",
            '  <circle cx="140" cy="140" r="96" stroke="#F5C869" stroke-width="0.75" stroke-opacity="0.18" stroke-dasharray="2 6"/>',
            '  <circle cx="140" cy="140" r="42" stroke="#F5C869" stroke-width="0.75" stroke-opacity="0.15"/>',
            *edges,
            *nodes,
            "</svg>",
            "",
        ]
    )


def build_favicon_svg() -> str:
    """High-contrast golden Fourier star favicon."""
    cx, cy = 32.0, 32.0
    steps = 120
    pts: list[str] = []
    for i in range(steps):
        theta = (2.0 * math.pi * i) / steps - math.pi / 2.0
        r = 13.8 + 7.2 * math.cos(5.0 * (theta + math.pi / 2.0)) + 2.6 * math.cos(10.0 * (theta + math.pi / 2.0))
        x = cx + r * math.cos(theta)
        y = cy + r * math.sin(theta)
        pts.append(f"{'M' if i == 0 else 'L'}{x:.2f},{y:.2f}")
    d = " ".join(pts) + " Z"

    return "\n".join(
        [
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">',
            '  <rect width="64" height="64" rx="14" fill="#05060A"/>',
            '  <rect x="1.5" y="1.5" width="61" height="61" rx="12.5" stroke="#F5C869" stroke-opacity="0.28" stroke-width="1"/>',
            f'  <path d="{d}" fill="#F5C869" fill-opacity="0.20" stroke="#F5C869" stroke-width="2" stroke-linejoin="round"/>',
            '  <circle cx="32" cy="32" r="2.8" fill="#F5C869"/>',
            "</svg>",
            "",
        ]
    )


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    files = {
        "fourier-star.svg": build_fourier_star_svg(),
        "derangement-cycle.svg": build_derangement_cycle_svg(),
        "favicon.svg": build_favicon_svg(),
    }
    for filename, content in files.items():
        target = OUT_DIR / filename
        target.write_text(content, encoding="utf-8")
        print(f"[manim-pipeline] wrote {target} (manim_installed={HAS_MANIM})")


if __name__ == "__main__":
    main()
