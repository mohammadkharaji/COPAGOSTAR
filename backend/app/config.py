import os
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.environ.get('SR_DATA_DIR', ROOT / 'data'))
RAW_DIR = Path(os.environ.get('SR_RAW_DIR', DATA_DIR / 'raw'))
DB_PATH = Path(os.environ.get('SR_DB_PATH', DATA_DIR / 'sr.duckdb'))
# Mirrors the Excel workbook's "Promosion Kala" measure, which intentionally points at legacy 1404 sources
# (evaluates to zero for 1405+ data). Kept aliased as PROMO_KALA_SOURCES for backwards compatibility.
LEGACY_PROMO_KALA_SOURCES = ("SRPromotionsProcedure1404", "SRPromotionsProcedure1404Chain")
PROMO_KALA_SOURCES = LEGACY_PROMO_KALA_SOURCES
# Extra non-working days as Jalali dates, e.g. SR_HOLIDAYS="1405/08/05,1405/08/12" or per-year SR_HOLIDAYS_1405 / SR_HOLIDAYS_1406.
def holidays_for_year(year: int | None = None) -> tuple[str, ...]:
    base = [x.strip() for x in os.environ.get("SR_HOLIDAYS", "").split(",") if x.strip()]
    if year is not None:
        yr_items = [x.strip() for x in os.environ.get(f"SR_HOLIDAYS_{year}", "").split(",") if x.strip()]
        return tuple(dict.fromkeys([*base, *yr_items]))
    for k, v in os.environ.items():
        if k.startswith("SR_HOLIDAYS_") and k[12:].isdigit():
            base.extend(x.strip() for x in v.split(",") if x.strip())
    return tuple(dict.fromkeys(base))


HOLIDAYS = holidays_for_year()

CORES ={'kg': 'کوپا گستر', 'ch': 'زنجیره ای'}
DEFAULT_CORE = 'kg'

# Experimental agent feature flag (disabled by default in production)
ENABLE_EXPERIMENTAL_AGENT = os.environ.get("ENABLE_EXPERIMENTAL_AGENT", "false").lower() in ("1", "true", "yes")

# BI sync schedule: list of {hour, minute} when a sync should fire.
# Each hour is 0‑23, minute 0‑59. Default [{hour: 0, minute: 0}] means only midnight.
# Read from data/bi_sync_schedule.json by the scheduler (admin-editable via Data Health).
def bi_sync_schedule_path() -> Path:
    return Path(os.environ.get("SR_DATA_DIR", ROOT / "data")) / "bi_sync_schedule.json"

