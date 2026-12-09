"""Achievement-ladder scoring for the visitor club.

Pure module: holds no I/O, database or FastAPI code. Only Pydantic models and functions.
"""
from typing import Literal
import math

from pydantic import BaseModel, Field, model_validator

DEFAULT_LADDER: list[list[float]] = [[0.6, 8.75], [0.7, 11.38], [0.8, 14.79], [0.9, 19.23], [1.05, 25]]
DEFAULT_BASKET_LADDER: list[list[float]] = [[2, 8.75], [3, 11.38], [4, 14.79], [5, 19.23], [6, 25]]
DEFAULT_BASKET_THRESHOLD = 0.7
WEIGHT_TOLERANCE = 0.001


class Kpi(BaseModel):
    key: str
    label: str
    metric: Literal["rial", "coverage", "coverage_count", "basket", "new_customers", "cartons", "collection_days", "yoy_growth"]
    direction: Literal["asc", "desc"] = "asc"
    weight: float = Field(gt=0, le=1)
    ladder: list[list[float]]
    product_groups: list[str] | None = None
    target_categories: list[str] | None = None
    threshold: float = Field(DEFAULT_BASKET_THRESHOLD, gt=0, le=1)
    channel_relaxation: dict[str, float] | None = None
    coverage_fallback: Literal["none", "avg3m_plus_10pct"] = "none"
    branch_line_coverage_targets: dict[str, float] | None = None


class GradeBand(BaseModel):
    grade: str
    min_rial: float = Field(ge=0)


class PrizeRow(BaseModel):
    rank_from: int = Field(ge=1)
    rank_to: int = Field(ge=1)
    amount: float = Field(ge=0)


class PayoutTable(BaseModel):
    """Ranked payout: linear decay from rank 1 down to max_rank, or explicit custom bands."""
    mode: Literal["linear_decay", "custom_bands"] = "linear_decay"
    max_rank: int | None = Field(None, ge=1)
    rank_1_amount: float = Field(0, ge=0)
    step_down_amount: float = Field(0, ge=0)
    custom_bands: list[PrizeRow] | None = None

    @model_validator(mode="after")
    def _check(self) -> "PayoutTable":
        if self.mode == "linear_decay":
            if self.rank_1_amount < self.step_down_amount:
                raise ValueError("مبلغ رتبه اول نباید کمتر از مبلغ پله کاهش باشد")
        else:
            if not self.custom_bands:
                raise ValueError("برای جوایز بازه‌ای، بازه‌های سفارشی لازم است")
            _check_prizes(self.custom_bands)
        return self


class LadderConfig(BaseModel):
    kpis: list[Kpi] = Field(min_length=1, max_length=12)
    grade_bands: list[GradeBand]
    prize_table: list[PrizeRow]
    payout_table: PayoutTable | None = None

    @model_validator(mode="after")
    def _check(self) -> "LadderConfig":
        _check_kpis(self.kpis)
        _check_grades(self.grade_bands)
        _check_prizes(self.prize_table)
        return self


def compute_payout(rank: int | None, payout_cfg: PayoutTable | None, tie_count: int = 1) -> float:
    """Payout for a rank under the plan's payout table (0 outside the paid range).

    When `tie_count > 1`, splits the combined payout of the occupied rank slots
    `[rank .. rank + tie_count - 1]` equally so ties never exceed the plan budget.
    """
    if rank is None or payout_cfg is None:
        return 0.0
    slots = max(1, int(tie_count or 1))
    total = 0.0
    for r in range(rank, rank + slots):
        if payout_cfg.mode == "linear_decay":
            if payout_cfg.max_rank and r > payout_cfg.max_rank:
                continue
            total += max(0.0, payout_cfg.rank_1_amount - (r - 1) * payout_cfg.step_down_amount)
        else:
            total += prize_for(payout_cfg.custom_bands or [], r) or 0.0
    return round(total / slots, 2) if slots > 1 else total


def _check_ladder(ladder: list[list[float]], label: str, direction: str = "asc") -> None:
    if not ladder:
        raise ValueError(f"نردبان «{label}» خالی است")
    if any(len(pair) != 2 or any(not math.isfinite(v) or v < 0 for v in pair) for pair in ladder):
        raise ValueError(f"پله‌های نردبان «{label}» باید شامل آستانه و امتیاز نامنفی و محدود باشند")
    for (t1, s1), (t2, s2) in zip(ladder, ladder[1:]):
        if t2 <= t1:
            raise ValueError(f"آستانه‌های نردبان «{label}» باید اکیداً صعودی باشند")
        if direction == "asc" and s2 < s1:
            raise ValueError(f"امتیاز نردبان «{label}» نباید کاهش یابد")
        if direction == "desc" and s2 > s1:
            raise ValueError(f"امتیاز نردبان معکوس «{label}» نباید افزایش یابد")


def _check_kpis(kpis: list[Kpi]) -> None:
    keys = [k.key for k in kpis]
    if len(set(keys)) != len(keys):
        raise ValueError("کلید شاخص‌ها باید یکتا باشد")
    total = sum(k.weight for k in kpis)
    if abs(total - 1) > WEIGHT_TOLERANCE:
        raise ValueError(f"جمع وزن شاخص‌ها باید ۱ باشد (اکنون {total:g})")
    for kpi in kpis:
        _check_ladder(kpi.ladder, kpi.label, kpi.direction)
        scoped_metrics = ("rial", "cartons", "coverage", "coverage_count")
        if kpi.product_groups is not None and kpi.metric not in scoped_metrics:
            raise ValueError(f"گروه‌های محصول فقط برای شاخص ریالی، کارتنی یا پوشش مجازند ({kpi.label})")
        if kpi.target_categories is not None:
            if kpi.metric not in scoped_metrics:
                raise ValueError(f"دسته‌های هدف فقط برای شاخص ریالی، کارتنی یا پوشش مجازند ({kpi.label})")
            if any(not str(c).strip() for c in kpi.target_categories):
                raise ValueError(f"نام دسته هدف در شاخص «{kpi.label}» نباید خالی باشد")
        if kpi.branch_line_coverage_targets is not None:
            for bl_key, val in kpi.branch_line_coverage_targets.items():
                if not math.isfinite(val) or val < 0:
                    raise ValueError(f"هدف پوشش شعبه-لاین «{bl_key}» نامعتبر است")
        if kpi.channel_relaxation:
            for ch, factor in kpi.channel_relaxation.items():
                if not math.isfinite(factor) or factor < 1.0:
                    raise ValueError(f"ضریب انعطاف کانال «{ch}» باید حداقل ۱٫۰ باشد")


def _check_grades(bands: list[GradeBand]) -> None:
    letters = [b.grade for b in bands]
    if len(set(letters)) != len(letters):
        raise ValueError("حروف درجه‌بندی باید یکتا باشند")
    mins = [b.min_rial for b in bands]
    if any(m2 <= m1 for m1, m2 in zip(mins, mins[1:])):
        raise ValueError("بازه‌های درجه‌بندی باید به ترتیب صعودی حداقل ریال باشند")


def _check_prizes(table: list[PrizeRow]) -> None:
    for row in table:
        if row.rank_from > row.rank_to:
            raise ValueError("بازه رتبه جایزه نامعتبر است: رتبه شروع بزرگ‌تر از پایان است")
    ordered = sorted(table, key=lambda r: r.rank_from)
    for prev, cur in zip(ordered, ordered[1:]):
        if cur.rank_from <= prev.rank_to:
            raise ValueError("بازه‌های رتبه جوایز نباید با هم هم‌پوشانی داشته باشند")


def ladder_score(
    ladder: list[list[float]], value: float | None, direction: str = "asc", relaxation: float = 1.0
) -> float:
    if value is None or not math.isfinite(value):
        return 0.0
    if direction == "desc":
        if value <= 0:
            return 0.0
        rel = max(1.0, float(relaxation or 1.0))
        for threshold, points in ladder:
            if value <= threshold * rel:
                return points
        return 0.0
    score = 0.0
    for threshold, points in ladder:
        if value >= threshold:
            score = points
    return score


def kpi_value(
    kpi: Kpi, target: float | None, actual: float | None, basket_groups: int, new_customers: int = 0
) -> float | None:
    if kpi.metric == "basket":
        return float(basket_groups)
    if kpi.metric == "new_customers":
        return float(max(0, int(new_customers)))
    if kpi.metric == "coverage_count":
        return float(max(0.0, actual or 0.0))
    if kpi.direction == "desc":
        return float(actual) if (actual is not None and actual > 0) else None
    if not target:
        return 0.0
    return max(float(actual or 0.0) / target, 0.0)


def month_score(
    config: LadderConfig,
    inputs: dict[str, tuple[float | None, float]],
    basket_groups: int,
    new_customers: int = 0,
    channel: str | None = None,
) -> tuple[float, list[dict]]:
    total = 0.0
    kpis: list[dict] = []
    for kpi in config.kpis:
        target, actual = inputs.get(kpi.key, (None, 0.0))
        ratio = kpi_value(kpi, target, actual, basket_groups, new_customers)
        rel = (kpi.channel_relaxation or {}).get(channel or "", 1.0) if kpi.direction == "desc" else 1.0
        score = ladder_score(kpi.ladder, ratio, kpi.direction, rel)
        weighted = score * kpi.weight
        total += weighted
        actual_out = float(max(0, int(new_customers))) if kpi.metric == "new_customers" else actual
        kpis.append({
            "key": kpi.key, "label": kpi.label, "metric": kpi.metric, "direction": kpi.direction,
            "target": target, "actual": actual_out, "ratio": ratio if ratio is not None else 0.0,
            "score": score, "weight": kpi.weight, "weighted": weighted, "ladder": kpi.ladder,
            "relaxation": rel, "threshold": kpi.threshold,
            "product_groups": kpi.product_groups, "target_categories": kpi.target_categories,
        })
    return total, kpis


def grade_for(bands: list[GradeBand], avg_rial: float) -> str:
    grade = "C"
    for band in bands:
        if band.min_rial <= avg_rial:
            grade = band.grade
    return grade


def dense_ranks(values: dict[str, float]) -> dict[str, int]:
    rounded = {key: round(float(v), 4) for key, v in values.items()}
    order = {v: i + 1 for i, v in enumerate(sorted(set(rounded.values()), reverse=True))}
    return {key: order[v] for key, v in rounded.items()}


def prize_for(table: list[PrizeRow], rank: int | None) -> float | None:
    if rank is None:
        return None
    for row in table:
        if row.rank_from <= rank <= row.rank_to:
            return row.amount
    return None
