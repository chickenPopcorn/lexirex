"""Keep the Talesaurus color guide and swatches in sync with colors.css."""
import argparse
from pathlib import Path
import re

design = Path(__file__).resolve().parent
guide = design.parent / "DESIGN.md"
swatches = design / "moss-and-linen.svg"
colors = dict(re.findall(r"--([a-z-]+):\s*(#[0-9a-f]{6});", (design / "colors.css").read_text()))


def chart():
    rows = [
        ("ground", "paper", "line"),
        ("ink", "secondary", "action"),
        ("active", "underline", "spoken"),
        ("success", "seal", "success-line"),
        ("retry", "slot", "slot-edge"),
    ]
    if set(colors) != {token for row in rows for token in row}:
        raise ValueError("Check the swatch layout against colors.css")
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 396" font-family="Georgia, serif">',
        '<title>Moss &amp; Linen · Talesaurus interface colors</title>',
        f'<rect width="780" height="396" rx="15" fill="{colors["paper"]}"/>',
    ]
    for y, row in enumerate(rows):
        for x, token in enumerate(row):
            value = colors[token]
            parts.extend([
                f'<g transform="translate({28 + x*249} {24 + y*75})">',
                f'<rect width="48" height="48" rx="12" fill="{value}" stroke="{colors["ink"]}" stroke-opacity=".15"/>',
                f'<text x="63" y="19" font-size="20" fill="{colors["ink"]}">--{token}</text>',
                f'<text x="63" y="42" font-size="16" fill="{colors["secondary"]}">{value}</text>',
                '</g>',
            ])
    return "\n".join(parts + ["</svg>", ""])


def luminance(token):
    channels = [int(colors[token][n:n+2], 16) / 255 for n in (1, 3, 5)]
    linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in channels]
    return sum(a*b for a, b in zip(linear, (.2126, .7152, .0722)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Refresh the YAML colors and SVG")
    args = parser.parse_args()
    for fg in ("ink", "secondary", "action", "active", "success", "retry"):
        for bg in ("ground", "paper"):
            if (luminance(bg)+.05)/(luminance(fg)+.05) < 4.5:
                raise SystemExit(f"Insufficient text contrast for {fg} on {bg}")
    text = guide.read_text()
    block = "".join(f'  {name}: "{value}"\n' for name, value in colors.items())
    updated, count = re.subn(r"(?m)^colors:\n(?:  [^\n]*\n)+", "colors:\n"+block, text, count=1)
    if not count or set(re.findall(r"\{colors\.([a-z-]+)\}", text)) - colors.keys():
        raise SystemExit("Check DESIGN.md frontmatter and component color references")
    if args.write:
        guide.write_text(updated)
        swatches.write_text(chart())
    elif updated != text or not swatches.exists() or swatches.read_text() != chart():
        raise SystemExit("Palette out of sync. Run python3 design/palette.py --write")
    print(f"Moss & Linen · {len(colors)} colors · guide, swatches and text contrast verified")
