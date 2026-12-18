"""Small, dependency-free statistics used by the player analytics.

Everything here is deliberately conservative: the analytics only call something a *pattern* or a
*trend* when these tests say the data supports it, and report everything else as an observation.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from statistics import fmean

Z_95 = 1.959964

# Two-sided 95 % critical values of Student's t for 1..30 degrees of freedom.
_T_95 = (
    12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228,
    2.201, 2.179, 2.160, 2.145, 2.131, 2.120, 2.110, 2.101, 2.093, 2.086,
    2.080, 2.074, 2.069, 2.064, 2.060, 2.056, 2.052, 2.048, 2.045, 2.042,
)


def t_critical_95(df: int) -> float:
    """Two-sided 95 % t critical value; beyond 30 df, a slightly conservative large-sample value."""
    if df < 1:
        raise ValueError("degrees of freedom must be positive")
    if df <= len(_T_95):
        return _T_95[df - 1]
    if df <= 60:
        return 2.000
    return Z_95


def wilson_interval(successes: int, trials: int, z: float = Z_95) -> tuple[float, float]:
    """Wilson score interval for a proportion; well-behaved for small samples and 0/n, n/n."""
    if trials <= 0:
        return (0.0, 1.0)
    if not 0 <= successes <= trials:
        raise ValueError("successes must be between 0 and trials")
    p = successes / trials
    z2 = z * z
    denom = 1 + z2 / trials
    centre = (p + z2 / (2 * trials)) / denom
    half = z * math.sqrt(p * (1 - p) / trials + z2 / (4 * trials * trials)) / denom
    return (max(0.0, centre - half), min(1.0, centre + half))


@dataclass(frozen=True)
class Trend:
    """Least-squares slope of ``values`` against their order (0, 1, 2, ...), with a 95 % CI."""

    n: int
    slope: float
    low: float
    high: float

    @property
    def excludes_zero(self) -> bool:
        return self.low > 0 or self.high < 0


def linear_trend(values: list[float]) -> Trend | None:
    """Slope per step with a 95 % confidence interval; None with fewer than 3 points."""
    n = len(values)
    if n < 3:
        return None
    xs = range(n)
    x_mean = (n - 1) / 2
    y_mean = fmean(values)
    sxx = sum((x - x_mean) ** 2 for x in xs)
    slope = sum((x - x_mean) * (y - y_mean) for x, y in zip(xs, values, strict=True)) / sxx
    intercept = y_mean - slope * x_mean
    residual_ss = sum((y - (intercept + slope * x)) ** 2 for x, y in zip(xs, values, strict=True))
    se = math.sqrt(residual_ss / (n - 2) / sxx)
    half = t_critical_95(n - 2) * se
    return Trend(n=n, slope=slope, low=slope - half, high=slope + half)
