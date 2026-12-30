"""Embed the same paper stock in the standalone offline pages as in v0."""
from base64 import b64encode
from pathlib import Path


def inline_stock():
    root = Path(__file__).resolve().parent
    grain = b64encode((root / 'watercolor-paper.webp').read_bytes()).decode()
    return (root / 'stock.css').read_text().replace(
        'watercolor-paper.webp', f'data:image/webp;base64,{grain}'
    )
