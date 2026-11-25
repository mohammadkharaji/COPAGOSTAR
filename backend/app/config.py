import os
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.environ.get('SR_DATA_DIR', ROOT / 'data'))
RAW_DIR = Path(os.environ.get('SR_RAW_DIR', DATA_DIR / 'raw'))
DB_PATH = Path(os.environ.get('SR_DB_PATH', DATA_DIR / 'sr.duckdb'))
# Mirrors the model's "Promosion Kala" measure, which still points at 1404 sources (zero for 1405 data).
PROMO_KALA_SOURCES = ("SRPromotionsProcedure1404", "SRPromotionsProcedure1404Chain")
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

