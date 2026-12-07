"""Repaso espaciado con cajas de Leitner.

Aciertas → la tarjeta sube de caja y vuelve más tarde.
Fallas   → vuelve a la caja 1 y sale mañana.
"""

from datetime import date, timedelta

# Días hasta el próximo repaso según la caja en la que queda la tarjeta.
INTERVALS = {1: 1, 2: 3, 3: 7, 4: 14, 5: 30}
MAX_BOX = 5


def first_review(today: date) -> date:
    return today + timedelta(days=INTERVALS[1])


def apply_review(box: int, correct: bool, today: date) -> tuple[int, date]:
    new_box = min(box + 1, MAX_BOX) if correct else 1
    return new_box, today + timedelta(days=INTERVALS[new_box])
