"""Idempotent seeder for Azar 1405 (14050901-14050930) Sales Power Club visitor campaigns.

Reads campaign definitions and validates each with `LadderConfig.model_validate`, then upserts into
`plans` via `app.club_store` (supports both local club.duckdb and production PostgreSQL SR_CLUB_PG_DSN).
"""
from __future__ import annotations

from datetime import datetime
import json
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app import club_store
from app.club_ladder import LadderConfig

EIN_BRANCH_LINE_COVERAGE_TARGETS: dict[str, float] = {
    "شعبه اصفهان|لاین داروخانه": 417,
    "شعبه اصفهان|لاین سوپرمارکت": 469,
    "شعبه تنکابن|لاین داروخانه": 52,
    "شعبه تنکابن|لاین سوپرمارکت": 104,
    "شعبه تهران|لاین داروخانه": 678,
    "شعبه تهران|لاین سوپرمارکت": 940,
    "شعبه رشت|لاین داروخانه": 240,
    "شعبه رشت|لاین سوپرمارکت": 146,
    "شعبه شهرکرد|لاین داروخانه": 73,
    "شعبه شهرکرد|لاین سوپرمارکت": 89,
    "شعبه شیراز|لاین داروخانه": 209,
    "شعبه شیراز|لاین سوپرمارکت": 209,
    "شعبه قزوین|لاین داروخانه": 104,
    "شعبه قزوین|لاین سوپرمارکت": 104,
    "شعبه قم|لاین داروخانه": 68,
    "شعبه قم|لاین سوپرمارکت": 47,
    "شعبه کرج|لاین داروخانه": 438,
    "شعبه کرج|لاین سوپرمارکت": 313,
}

DEFAULT_GRADE_BANDS = [
    {"grade": "C", "min_rial": 0},
    {"grade": "B", "min_rial": 5_000_000_000},
    {"grade": "A", "min_rial": 15_000_000_000},
]

AZAR_1405_PLANS: list[dict] = [
    {
        "name": "طرح اوکوپا — آذر ۱۴۰۵",
        "kind": "visitor",
        "core": "kg",
        "start_key": 14050901,
        "end_key": 14050930,
        "role_level": "visitor",
        "config": {
            "kpis": [
                {
                    "key": "okopa_coverage",
                    "label": "اشتراک اوکوپا (تعداد مشتری)",
                    "metric": "coverage_count",
                    "direction": "asc",
                    "weight": 0.60,
                    "ladder": [[45, 10.0], [55, 17.5], [70, 25.0]],
                    "target_categories": ["اوکوپا"],
                },
                {
                    "key": "okopa_rial",
                    "label": "تحقق تارگت ریالی اوکوپا",
                    "metric": "rial",
                    "direction": "asc",
                    "weight": 0.40,
                    "ladder": [[0.80, 12.5], [0.90, 18.75], [1.00, 25.0]],
                    "target_categories": ["اوکوپا"],
                },
            ],
            "grade_bands": DEFAULT_GRADE_BANDS,
            "prize_table": [
                {"rank_from": 1, "rank_to": 1, "amount": 400_000_000},
                {"rank_from": 2, "rank_to": 3, "amount": 300_000_000},
                {"rank_from": 4, "rank_to": 10, "amount": 200_000_000},
            ],
        },
    },
    {
        "name": "طرح ویفر شکلاتی (۵ لایه) — آذر ۱۴۰۵",
        "kind": "visitor",
        "core": "kg",
        "start_key": 14050901,
        "end_key": 14050930,
        "role_level": "visitor",
        "config": {
            "kpis": [
                {
                    "key": "choco_wafer_coverage",
                    "label": "اشتراک ویفر شکلاتی (تعداد مشتری)",
                    "metric": "coverage_count",
                    "direction": "asc",
                    "weight": 0.60,
                    "ladder": [[45, 10.0], [55, 17.5], [70, 25.0]],
                    "target_categories": ["ویفر شکلاتی"],
                },
                {
                    "key": "choco_wafer_rial",
                    "label": "تحقق تارگت ریالی ویفر شکلاتی",
                    "metric": "rial",
                    "direction": "asc",
                    "weight": 0.40,
                    "ladder": [[0.80, 12.5], [0.90, 18.75], [1.00, 25.0]],
                    "target_categories": ["ویفر شکلاتی"],
                },
            ],
            "grade_bands": DEFAULT_GRADE_BANDS,
            "prize_table": [
                {"rank_from": 1, "rank_to": 1, "amount": 400_000_000},
                {"rank_from": 2, "rank_to": 3, "amount": 300_000_000},
                {"rank_from": 4, "rank_to": 10, "amount": 200_000_000},
            ],
        },
    },
    {
        "name": "طرح آرایشی و بهداشتی (EIN) — آذر ۱۴۰۵",
        "kind": "visitor",
        "core": "kg",
        "start_key": 14050901,
        "end_key": 14050930,
        "role_level": "visitor",
        "config": {
            "kpis": [
                {
                    "key": "ein_rial",
                    "label": "تحقق ریالی آرایشی و بهداشتی (EIN)",
                    "metric": "rial",
                    "direction": "asc",
                    "weight": 0.50,
                    "ladder": [[0.60, 8.75], [0.70, 11.38], [0.80, 14.79], [0.90, 19.23], [1.00, 25.0]],
                    "product_groups": ["آرایشی بهداشتی"],
                },
                {
                    "key": "ein_coverage",
                    "label": "پوشش اشتراک آرایشی و بهداشتی (EIN)",
                    "metric": "coverage",
                    "direction": "asc",
                    "weight": 0.50,
                    "ladder": [[0.60, 8.75], [0.70, 11.38], [0.80, 14.79], [0.90, 19.23], [1.00, 25.0]],
                    "product_groups": ["آرایشی بهداشتی"],
                    "coverage_fallback": "avg3m_plus_10pct",
                    "branch_line_coverage_targets": EIN_BRANCH_LINE_COVERAGE_TARGETS,
                },
            ],
            "grade_bands": DEFAULT_GRADE_BANDS,
            "prize_table": [
                {"rank_from": 1, "rank_to": 1, "amount": 140_000_000},
                {"rank_from": 2, "rank_to": 5, "amount": 100_000_000},
                {"rank_from": 6, "rank_to": 15, "amount": 70_000_000},
            ],
        },
    },
]


def seed_plans() -> list[dict]:
    """Validate and idempotently upsert the Azar 1405 visitor club plans."""
    now = datetime.now().isoformat(timespec="seconds")
    results: list[dict] = []
    with club_store.write_lock:
        con = club_store.connect()
        try:
            for spec in AZAR_1405_PLANS:
                cfg = LadderConfig.model_validate(spec["config"])
                cfg_json = json.dumps(cfg.model_dump(), ensure_ascii=False)
                existing = con.execute(
                    "SELECT id FROM plans WHERE kind=? AND name=? AND start_key=? AND end_key=?",
                    [spec["kind"], spec["name"], spec["start_key"], spec["end_key"]],
                ).fetchone()
                if existing:
                    pid = int(existing[0])
                    con.execute(
                        "UPDATE plans SET core=?, rial_per_point=0, active=TRUE, plan_type='ladder', "
                        "config=?, role_level=? WHERE id=?",
                        [spec["core"], cfg_json, spec["role_level"], pid],
                    )
                    action = "updated"
                else:
                    pid = club_store.next_id(con, "plans", table="plans")
                    con.execute(
                        "INSERT INTO plans (id, kind, name, core, start_key, end_key, rial_per_point, active, "
                        "created_at, target_points, tier_points, rules, plan_type, config, role_level) "
                        "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        [
                            pid,
                            spec["kind"],
                            spec["name"],
                            spec["core"],
                            spec["start_key"],
                            spec["end_key"],
                            0.0,
                            True,
                            now,
                            None,
                            None,
                            None,
                            "ladder",
                            cfg_json,
                            spec["role_level"],
                        ],
                    )
                    action = "inserted"
                results.append({"id": pid, "name": spec["name"], "action": action})
        finally:
            con.close()
    return results


if __name__ == "__main__":
    out = seed_plans()
    for row in out:
        print(f"{row['action'].upper()} plan id={row['id']}: {row['name']}")
