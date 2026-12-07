from datetime import date, timedelta

from app.routers.stats import streaks
from app.services.confidence import DomainConfidence, DomainScore, domain_confidence, readiness
from app.services.leitner import apply_review

D = date(2026, 12, 1)


def test_recent_weighs_latest_exams_more():
    scores = [
        DomainScore(D, 1, 4, 10),  # diagnóstico flojo: 40 %
        DomainScore(D + timedelta(days=10), 2, 7, 10),
        DomainScore(D + timedelta(days=20), 3, 8, 10),
        DomainScore(D + timedelta(days=30), 4, 9, 10),
    ]
    c = domain_confidence(1, 0.3, scores)
    assert c.attempts == 4
    assert round(c.historic, 3) == 0.7
    # últimos 3: 0.9*3 + 0.8*2 + 0.7*1 = 5.0 / 6
    assert round(c.recent, 4) == round(5.0 / 6, 4)
    assert round(c.trend, 2) == 0.1
    assert c.history == [0.4, 0.7, 0.8, 0.9]


def test_no_data_domain():
    c = domain_confidence(1, 0.3, [])
    assert c.recent is None and c.historic is None


def test_readiness_uses_only_covered_weight():
    confs = [
        DomainConfidence(1, 0.30, recent=0.8),
        DomainConfidence(2, 0.26, recent=0.6),
        DomainConfidence(3, 0.24),
        DomainConfidence(4, 0.20),
    ]
    score, coverage = readiness(confs)
    assert round(score, 4) == round((0.8 * 0.3 + 0.6 * 0.26) / 0.56, 4)
    assert round(coverage, 2) == 0.56


def test_leitner():
    assert apply_review(1, True, D) == (2, D + timedelta(days=3))
    assert apply_review(5, True, D) == (5, D + timedelta(days=30))
    assert apply_review(4, False, D) == (1, D + timedelta(days=1))


def test_streaks():
    today = date(2026, 12, 10)
    days = {today - timedelta(days=i) for i in (1, 2, 3)} | {date(2026, 11, 1), date(2026, 11, 2)}
    assert streaks(days, today) == (3, 3)  # hoy sin estudiar: la racha de ayer sigue viva
    assert streaks(days | {today}, today) == (4, 4)
    assert streaks({today - timedelta(days=2)}, today) == (0, 1)
