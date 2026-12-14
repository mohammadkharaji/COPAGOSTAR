"""Sales Milestone & Inventory Alert Notifications API (`/api/notifications/milestones`).

Respects RBAC core access, branch/supervisor/visitor scope isolation, and
page-level gating (target/overview vs inventory) so scoped users only receive
milestones and stockout warnings within their own territory.
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from . import bi_sync_service, inventory, rbac, target
from .config import CORES
from .query_helpers import cache_get, cache_set, db_version, scope_signature

router = APIRouter(prefix="/api/notifications", tags=["notifications"])

_MILESTONE_THRESHOLDS = (
    (1.0, 100, "۱۰۰٪", "success"),
    (0.8, 80, "۸۰٪", "info"),
    (0.5, 50, "۵۰٪", "info"),
)


def _pages_key(p: Any) -> tuple[str, ...]:
    if getattr(p, "is_admin", False):
        return ("*",)
    pages = getattr(p, "pages", None) or ()
    return tuple(sorted(str(x) for x in pages))


@router.get("/milestones")
def list_milestones(core: str = Query("kg")):
    """Return RBAC-scoped sales milestones, BI sync completion, and low-stock (<7d) alerts."""
    if core not in CORES:
        raise HTTPException(400, "هسته فروش نامعتبر است")

    p = rbac.require()
    rbac.check_core(core)

    sync_status = bi_sync_service.read_status()
    sync_ts = str(
        sync_status.get("finished_at")
        or sync_status.get("last_sync_at")
        or sync_status.get("updated_at")
        or ""
    )
    sync_state = str(sync_status.get("state") or "never")

    ck = (
        "notifications_milestones",
        db_version(),
        scope_signature(),
        _pages_key(p),
        core,
        sync_state,
        sync_ts,
    )
    if (hit := cache_get(ck)) is not None:
        return hit

    items: list[dict[str, Any]] = []

    # 1. BI sync completion event
    if sync_state in ("ok", "success") or (sync_state == "idle" and sync_ts):
        items.append(
            {
                "id": f"bi_sync:{sync_ts or sync_state}",
                "kind": "bi_sync",
                "severity": "info",
                "title": "همگام‌سازی داده‌های BI تکمیل شد",
                "detail": str(sync_status.get("message") or "اطلاعات فروش و موجودی با موفقیت به‌روزرسانی شد."),
                "target_page": "overview",
                "core": core,
                "timestamp": sync_ts,
            }
        )

    # 2. Target threshold milestones (50% / 80% / 100%)
    user_pages = getattr(p, "pages", ()) or ()
    can_target = p.is_admin or ("target" in user_pages) or ("overview" in user_pages)
    if can_target:
        try:
            rep = target.build_report(core=core, by="branch")
            if rep and rep.get("available"):
                ym = str(rep.get("month") or "")
                milestone_rows: list[tuple[float, dict[str, Any]]] = []
                for row in rep.get("rows") or []:
                    if row.get("synthetic"):
                        continue
                    pct = row.get("rial_pct")
                    if pct is None:
                        target_rial = row.get("target_rial") or 0
                        sales_rial = row.get("sales_rial") or 0
                        pct = (sales_rial / target_rial) if target_rial > 0 else None
                    if pct is None:
                        continue
                    for min_ratio, pct_num, pct_fa, severity in _MILESTONE_THRESHOLDS:
                        if pct >= min_ratio:
                            key = str(row.get("key") or row.get("label") or "")
                            label = str(row.get("label") or key)
                            pct_display = round(pct * 100, 1)
                            milestone_rows.append(
                                (
                                    float(pct),
                                    {
                                        "id": f"target:{core}:{ym}:{key}:{pct_num}",
                                        "kind": "target_milestone",
                                        "severity": severity,
                                        "title": f"عبور شعبه {label} از مرز {pct_fa} تارگت",
                                        "detail": f"تحقق فعلی: {pct_display}٪ در ماه {ym}",
                                        "target_page": "target",
                                        "branch": label,
                                        "core": core,
                                        "milestone_pct": pct_num,
                                        "timestamp": ym,
                                    },
                                )
                            )
                            break
                milestone_rows.sort(key=lambda pair: pair[0], reverse=True)
                items.extend(item for _, item in milestone_rows[:8])
        except HTTPException:
            pass

    # 3. Critical low-stock inventory warnings (< 7 days coverage)
    can_inventory = p.is_admin or ("inventory" in user_pages)
    if can_inventory:
        try:
            inv = inventory.inventory_coverage(core=core, status="critical", limit=10)
            if inv and inv.get("ready"):
                for row in (inv.get("items") or [])[:5]:
                    prod_name = str(row.get("product_name") or row.get("product_code") or "کالا")
                    prod_code = str(row.get("product_code") or "")
                    wh_code = str(row.get("warehouse_code") or "")
                    wh_name = str(row.get("warehouse_name") or wh_code or "انبار")
                    branch = str(row.get("branch") or "")
                    days_cover = row.get("days_of_cover")
                    cover_txt = f"{round(float(days_cover), 1)} روز" if days_cover is not None else "کمتر از ۷ روز"
                    items.append(
                        {
                            "id": f"inv_low:{core}:{wh_code}:{prod_code}",
                            "kind": "inventory_low",
                            "severity": "warning",
                            "title": f"هشدار کمبود موجودی: {prod_name}",
                            "detail": f"پوشش {cover_txt} در {wh_name}",
                            "target_page": "inventory",
                            "branch": branch,
                            "core": core,
                            "timestamp": str(inv.get("snapshot_date") or ""),
                        }
                    )
        except HTTPException:
            pass

    payload = {
        "core": core,
        "count": len(items),
        "items": items,
    }
    cache_set(ck, payload)
    return payload
