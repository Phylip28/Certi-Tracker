"""Orden manual de listas (módulos, lecciones)."""


def move(items: list, item, delta: int) -> None:
    """Sube o baja un elemento y renumera. En un extremo no hace nada."""
    i = items.index(item)
    j = i + delta
    if 0 <= j < len(items):
        items[i], items[j] = items[j], items[i]
    for n, x in enumerate(items):
        x.position = n
