import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Layers,
  PackageSearch,
  PackageX,
  Search,
  ShieldAlert,
  Target,
} from 'lucide-react'
import { useApi } from './api'
import { billions1, fa, fa1 } from './format'
import { IsometricWarehouseDeck } from './components/AntigravityPrimitives'

const CARD = 'bg-[var(--sr-bg-surface)] border border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.36)] rounded-2xl p-4'

const KIND_LABELS = {
  central: 'انبار مرکزی فروش',
  branch: 'انبار شعبه',
  special_unsellable: 'غیرقابل فروش',
  special_old_price: 'قیمت قدیم',
  chain_sales: 'فروش زنجیره‌ای',
  consignment: 'امانی',
  central_payam: 'مرکزی پیام / گیشا',
  factory: 'انبار کارخانه',
  other: 'سایر',
}

const COV_BADGES = {
  critical: { label: 'بحرانی (<۷ روز)', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  warning: { label: 'هشدار (۷-۱۵ روز)', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  healthy: { label: 'سالم', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  overstock: { label: 'بیش‌انباشت (>۶۰ روز)', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  dead: { label: 'راکد (بدون فروش ۳۰ر)', cls: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30' },
}

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))]
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export default function InventoryPage({ core = 'kg' }) {
  const [tab, setTab] = useState('overview')
  const [warehouseCode, setWarehouseCode] = useState('')
  const [warehouseKind, setWarehouseKind] = useState('')
  const [brand, setBrand] = useState('')
  const [mainGroup, setMainGroup] = useState('')
  const [search, setSearch] = useState('')
  const [covStatus, setCovStatus] = useState('all')

  const baseParams = useMemo(
    () => ({
      core,
      ...(warehouseCode ? { warehouse_code: warehouseCode } : {}),
      ...(warehouseKind ? { warehouse_kind: warehouseKind } : {}),
      ...(brand ? { brand } : {}),
      ...(mainGroup ? { main_group: mainGroup } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    }),
    [core, warehouseCode, warehouseKind, brand, mainGroup, search],
  )

  const ov = useApi('/inventory/overview', baseParams)
  const cov = useApi('/inventory/coverage', tab === 'coverage' ? { ...baseParams, status: covStatus } : null)
  const mat = useApi('/inventory/matrix', tab === 'matrix' ? baseParams : null)
  const hist = useApi('/inventory/history', tab === 'overview' ? { core, ...(warehouseCode ? { warehouse_code: warehouseCode } : {}) } : null)

  const data = ov.data
  const filters = data?.filters ?? { warehouses: [], brands: [], main_groups: [] }
  const kpis = data?.kpis ?? {}
  const health = data?.health ?? {}

  if (ov.loading && !data) {
    return <div className="banner" dir="rtl">در حال بارگذاری موجودی انبارها…</div>
  }
  if (ov.error) {
    return <div className="banner text-rose-300" dir="rtl">خطا در دریافت اطلاعات موجودی: {String(ov.error)}</div>
  }
  if (data && data.ready === false) {
    return (
      <div className={CARD} dir="rtl">
        <div className="flex items-center gap-3 text-amber-300">
          <Clock className="w-5 h-5 shrink-0" />
          <div>
            <div className="font-semibold">جدول موجودی انبارها هنوز همگام‌سازی نشده است</div>
            <div className="text-xs text-zinc-400 mt-1">
              لطفاً از صفحه «سلامت داده» یک‌بار همگام‌سازی BI را اجرا کنید تا موجودی انبارهای {core === 'ch' ? 'زنجیره‌ای' : 'کوپا گستر'} بارگذاری شود.
            </div>
          </div>
        </div>
      </div>
    )
  }

  const resetFilters = () => {
    setWarehouseCode('')
    setWarehouseKind('')
    setBrand('')
    setMainGroup('')
    setSearch('')
  }

  return (
    <div className="space-y-4" dir="rtl">
      {/* Header & Tabs */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300">
            <PackageSearch className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white">موجودی انبارها</h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-zinc-200">
                هسته: {core === 'ch' ? 'فروشگاه‌های زنجیره‌ای' : 'کوپا گستر (مویرگی)'}
              </span>
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">
              {health.synced_at ? `آخرین همگام‌سازی: ${health.synced_at.replace('T', ' ')}` : 'مقادیر تعدادی به کارتن استاندارد (ضریب dim_product)'}
            </div>
          </div>
        </div>

        <div data-tour="inventory-tabs" className="flex flex-wrap items-center gap-1.5 bg-black/30 p-1 rounded-xl border border-white/5">
          {[
            ['overview', 'نمای کلی و انبارها'],
            ['coverage', 'پوشش موجودی و تارگت'],
            ['matrix', 'ماتریس توزیع و انبارهای ویژه'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                tab === id
                  ? 'bg-violet-500/25 text-violet-200 border border-violet-400/40'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${CARD} flex flex-wrap items-center gap-2.5`}>
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-zinc-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی کد کالا، نام کالا یا برند…"
            className="w-full bg-black/30 border border-white/10 rounded-xl pr-9 pl-3 py-1.5 text-xs text-white placeholder:text-zinc-500 sr-focus-ring focus:border-violet-400/50"
          />
        </div>

        <select
          value={warehouseCode}
          onChange={(e) => setWarehouseCode(e.target.value)}
          className="bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-200"
        >
          <option value="">همه انبارهای مجاز</option>
          {filters.warehouses.map((w) => (
            <option key={w.warehouse_code} value={w.warehouse_code}>
              {w.warehouse_name} ({KIND_LABELS[w.warehouse_kind] || w.warehouse_kind})
            </option>
          ))}
        </select>

        <select
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
          className="bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-200"
        >
          <option value="">همه برندها</option>
          {filters.brands.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <select
          value={mainGroup}
          onChange={(e) => setMainGroup(e.target.value)}
          className="bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-200"
        >
          <option value="">همه گروه‌های اصلی</option>
          {filters.main_groups.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>

        {(warehouseCode || warehouseKind || brand || mainGroup || search) && (
          <button
            type="button"
            onClick={resetFilters}
            className="px-2.5 py-1.5 rounded-xl text-xs bg-white/5 hover:bg-white/10 text-zinc-300"
          >
            پاک‌کردن فیلترها
          </button>
        )}
      </div>

      {/* Data Health Warning Strip */}
      {(health.negative_rows > 0 || health.unmapped_multiplier_skus > 0) && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-4 text-xs text-amber-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            هشدار دقت داده:
          </div>
          {health.negative_rows > 0 && (
            <span>{fa(health.negative_rows)} ردیف دارای موجودی منفی در سرور BI</span>
          )}
          {health.unmapped_multiplier_skus > 0 && (
            <span>{fa(health.unmapped_multiplier_skus)} کد کالا بدون ضریب کارتن در dim_product (با ضریب ۱ محاسبه شده)</span>
          )}
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <>
          <div data-tour="inventory-kpis" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className={CARD}>
              <div className="text-xs text-zinc-400">موجودی قابل فروش (انبارهای فروش)</div>
              <div className="text-2xl font-bold text-violet-300 mt-1">{fa1(kpis.sellable_carton)} <span className="text-xs font-normal text-zinc-400">کارتن</span></div>
              <div className="text-[11px] text-zinc-500 mt-1">{fa(kpis.sku_count)} کد کالای فعال دارای موجودی</div>
            </div>

            <div className={CARD}>
              <div className="text-xs text-zinc-400">ارزش تخمینی (به نرخ فروش اخیر)</div>
              <div className="text-2xl font-bold text-emerald-300 mt-1">{billions1(kpis.estimated_value_rial)}</div>
              <div className="text-[11px] text-zinc-500 mt-1">بر اساس میانگین نرخ فروش ۳۰ روز اخیر</div>
            </div>

            {core === 'kg' ? (
              <>
                <div className={CARD}>
                  <div className="text-xs text-zinc-400">موجودی رزرو شده (سفارشات باز)</div>
                  <div className="text-2xl font-bold text-amber-300 mt-1">{fa1(kpis.reserved_carton)} <span className="text-xs font-normal text-zinc-400">کارتن</span></div>
                  <div className="text-[11px] text-zinc-500 mt-1">موجودی فیزیکی کل: {fa1(kpis.on_hand_carton)} کارتن</div>
                </div>
                <div className={CARD}>
                  <div className="text-xs text-zinc-400">انبارهای ویژه (غیرقابل فروش / قیمت قدیم)</div>
                  <div className="text-lg font-bold text-rose-300 mt-1">
                    {fa1(kpis.special_unsellable_carton)} <span className="text-xs font-normal text-zinc-400">کارتن غیرقابل فروش</span>
                  </div>
                  <div className="text-[11px] text-amber-300/90 mt-1">قیمت قدیم: {fa1(kpis.special_old_price_carton)} کارتن</div>
                </div>
              </>
            ) : (
              <>
                <div className={CARD}>
                  <div className="text-xs text-zinc-400">موجودی انبار مرکزی پیام / گیشا</div>
                  <div className="text-2xl font-bold text-cyan-300 mt-1">{fa1(kpis.central_payam_carton)} <span className="text-xs font-normal text-zinc-400">کارتن</span></div>
                  <div className="text-[11px] text-zinc-500 mt-1">ذخیره پشتیبانی زنجیره‌ای و مویرگی</div>
                </div>
                <div className={CARD}>
                  <div className="text-xs text-zinc-400">موجودی انبارهای کارخانه ۱ و ۲</div>
                  <div className="text-2xl font-bold text-amber-300 mt-1">{fa1(kpis.factory_carton)} <span className="text-xs font-normal text-zinc-400">کارتن</span></div>
                  <div className="text-[11px] text-zinc-500 mt-1">محصول آماده تحویل از خط تولید</div>
                </div>
              </>
            )}
          </div>

          {/* Isometric 3D Warehouse Stack */}
          <div data-tour="inventory-deck">
            <IsometricWarehouseDeck
              warehouses={data?.by_warehouse ?? []}
              selectedCode={warehouseCode}
              onSelect={setWarehouseCode}
              kindLabels={KIND_LABELS}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Warehouses Table */}
            <div className={CARD}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 font-semibold text-sm text-white">
                  <Building2 className="w-4 h-4 text-violet-400" />
                  تفکیک انبارها
                </div>
                <span className="text-[11px] text-zinc-400">برای فیلتر روی ردیف کلیک کنید</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="text-zinc-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 px-2">انبار</th>
                      <th className="py-2 px-2">نوع</th>
                      <th className="py-2 px-2">تنوع</th>
                      <th className="py-2 px-2">قابل فروش (کارتن)</th>
                      {core === 'kg' && <th className="py-2 px-2">رزرو</th>}
                      <th className="py-2 px-2">ارزش تخمینی</th>
                      <th className="py-2 px-2">آخرین گردش</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {(data?.by_warehouse ?? []).map((w) => (
                      <tr
                        key={w.warehouse_code}
                        onClick={() => setWarehouseCode((prev) => (prev === w.warehouse_code ? '' : w.warehouse_code))}
                        className={`cursor-pointer transition hover:bg-white/5 ${
                          warehouseCode === w.warehouse_code ? 'bg-violet-500/15' : ''
                        }`}
                      >
                        <td className="py-2 px-2 font-medium text-zinc-100">{w.warehouse_name}</td>
                        <td className="py-2 px-2 text-zinc-400">{KIND_LABELS[w.warehouse_kind] || w.warehouse_kind}</td>
                        <td className="py-2 px-2">{fa(w.sku_count)}</td>
                        <td className="py-2 px-2 font-semibold text-violet-300">{fa1(w.sellable_carton)}</td>
                        {core === 'kg' && <td className="py-2 px-2 text-amber-300">{fa1(w.reserved_carton)}</td>}
                        <td className="py-2 px-2 text-emerald-300">{billions1(w.estimated_value_rial)}</td>
                        <td className="py-2 px-2 text-zinc-400">{w.last_stock_date || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top Brands */}
            <div className={CARD}>
              <div className="flex items-center gap-2 font-semibold text-sm text-white mb-3">
                <Layers className="w-4 h-4 text-emerald-400" />
                موجودی به تفکیک برند (۲۰ برند برتر)
              </div>
              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-xs text-right">
                  <thead className="text-zinc-400 border-b border-white/10">
                    <tr>
                      <th className="py-2 px-2">برند</th>
                      <th className="py-2 px-2">تنوع کالا</th>
                      <th className="py-2 px-2">قابل فروش (کارتن)</th>
                      <th className="py-2 px-2">ارزش تخمینی</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {(data?.by_brand ?? []).map((b) => (
                      <tr
                        key={b.brand}
                        onClick={() => setBrand((prev) => (prev === b.brand ? '' : b.brand))}
                        className={`cursor-pointer hover:bg-white/5 ${brand === b.brand ? 'bg-emerald-500/15' : ''}`}
                      >
                        <td className="py-2 px-2 font-medium text-zinc-100">{b.brand}</td>
                        <td className="py-2 px-2 text-zinc-300">{fa(b.sku_count)}</td>
                        <td className="py-2 px-2 font-semibold text-violet-300">{fa1(b.sellable_carton)}</td>
                        <td className="py-2 px-2 text-emerald-300">{billions1(b.estimated_value_rial)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Daily Snapshot History (grows automatically over time) */}
          {(hist.data?.points?.length ?? 0) > 1 && (
            <div className={CARD}>
              <div className="text-sm font-semibold text-white mb-2">روند روزانه موجودی قابل فروش (اسنپ‌شات‌های ذخیره‌شده)</div>
              <div className="flex items-end gap-2 h-24 overflow-x-auto pt-2">
                {(() => {
                  const pts = hist.data.points
                  const maxVal = Math.max(...pts.map((x) => x.sellable_carton), 1)
                  return pts.map((pt) => (
                    <div key={pt.jdate_key} className="flex flex-col items-center min-w-[44px]">
                      <div
                        className="w-6 rounded-t bg-violet-500/60 border border-violet-400/40"
                        style={{ height: `${Math.max(8, Math.round((pt.sellable_carton / maxVal) * 64))}px` }}
                        title={`${pt.jdate_key}: ${fa1(pt.sellable_carton)} کارتن`}
                      />
                      <span className="text-[10px] text-zinc-400 mt-1">{String(pt.jdate_key).slice(4)}</span>
                    </div>
                  ))
                })()}
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: COVERAGE & TARGET READINESS */}
      {tab === 'coverage' && (
        <div className="space-y-4">
          {cov.loading && !cov.data ? (
            <div className="banner">در حال محاسبه پوشش موجودی و انطباق با تارگت…</div>
          ) : (
            <>
              {/* Status summary pills */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCovStatus('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs border ${
                    covStatus === 'all' ? 'bg-white/15 border-white/30 text-white' : 'bg-black/30 border-white/10 text-zinc-400'
                  }`}
                >
                  همه کالاها
                </button>
                {Object.entries(COV_BADGES).map(([k, meta]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCovStatus(k)}
                    className={`px-3 py-1.5 rounded-xl text-xs border transition ${
                      covStatus === k ? meta.cls : 'bg-black/30 border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {meta.label}: {fa(cov.data?.summary?.[k] ?? 0)}
                  </button>
                ))}
              </div>

              {/* Coverage table */}
              <div data-tour="inventory-coverage" className={CARD}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 font-semibold text-sm text-white">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    تحلیل روزهای پوشش موجودی (بر مبنای سرعت فروش ۳۰ روز اخیر)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `inventory-coverage-${core}.csv`,
                        ['کد کالا', 'نام کالا', 'برند', 'قابل فروش (کارتن)', 'میانگین فروش روزانه', 'روزهای پوشش', 'وضعیت'],
                        (cov.data?.items ?? []).map((r) => [
                          r.product_code, r.product_name, r.brand, r.sellable_carton,
                          r.avg_daily_carton, r.days_of_supply ?? '', COV_BADGES[r.status]?.label || r.status,
                        ]),
                      )
                    }
                    className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs bg-white/5 hover:bg-white/10 text-zinc-200"
                  >
                    <Download className="w-3.5 h-3.5" /> خروجی اکسل
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-xs text-right">
                    <thead className="text-zinc-400 border-b border-white/10 sticky top-0 bg-[var(--sr-bg-surface)]">
                      <tr>
                        <th className="py-2 px-2">کد</th>
                        <th className="py-2 px-2">نام کالا</th>
                        <th className="py-2 px-2">برند</th>
                        <th className="py-2 px-2">قابل فروش (کارتن)</th>
                        <th className="py-2 px-2">مصرف روزانه</th>
                        <th className="py-2 px-2">پوشش (روز)</th>
                        {cov.data?.show_central && <th className="py-2 px-2">موجودی مرکزی</th>}
                        <th className="py-2 px-2">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(cov.data?.items ?? []).map((r) => {
                        const badge = COV_BADGES[r.status] || COV_BADGES.healthy
                        return (
                          <tr key={r.product_code} className="hover:bg-white/5">
                            <td className="py-2 px-2 font-mono text-zinc-400">{r.product_code}</td>
                            <td className="py-2 px-2 text-zinc-100 font-medium">{r.product_name}</td>
                            <td className="py-2 px-2 text-zinc-300">{r.brand || '—'}</td>
                            <td className="py-2 px-2 font-semibold text-violet-300">{fa1(r.sellable_carton)}</td>
                            <td className="py-2 px-2 text-zinc-300">{fa1(r.avg_daily_carton)}</td>
                            <td className="py-2 px-2 font-semibold">{r.days_of_supply != null ? fa1(r.days_of_supply) : '—'}</td>
                            {cov.data?.show_central && (
                              <td className="py-2 px-2 text-cyan-300">{fa1(r.central_sellable_carton)}</td>
                            )}
                            <td className="py-2 px-2">
                              <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Target Readiness */}
              {(cov.data?.target_readiness?.length ?? 0) > 0 && (
                <div className={CARD}>
                  <div className="flex items-center gap-2 font-semibold text-sm text-white mb-3">
                    <Target className="w-4 h-4 text-amber-400" />
                    انطباق موجودی با باقیمانده تارگت ماه جاری ({cov.data.latest_ym})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-right">
                      <thead className="text-zinc-400 border-b border-white/10">
                        <tr>
                          <th className="py-2 px-2">{core === 'ch' ? 'دسته تارگت' : 'برند'}</th>
                          <th className="py-2 px-2">تارگت ماه (کارتن)</th>
                          <th className="py-2 px-2">فروش تا امروز</th>
                          <th className="py-2 px-2">باقیمانده تارگت</th>
                          <th className="py-2 px-2">موجودی قابل فروش</th>
                          <th className="py-2 px-2">کسری / مازاد</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {cov.data.target_readiness.map((t) => (
                          <tr key={t.label} className="hover:bg-white/5">
                            <td className="py-2 px-2 font-medium text-zinc-100">{t.label}</td>
                            <td className="py-2 px-2">{fa1(t.target_qty)}</td>
                            <td className="py-2 px-2 text-emerald-300">{fa1(t.sold_qty)}</td>
                            <td className="py-2 px-2 text-amber-300">{fa1(t.remaining_target_qty)}</td>
                            <td className="py-2 px-2 text-violet-300 font-semibold">{fa1(t.sellable_carton)}</td>
                            <td className="py-2 px-2">
                              <span className={`inline-flex items-center gap-1 font-semibold ${t.sufficient ? 'text-emerald-300' : 'text-rose-300'}`}>
                                {t.sufficient ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                                {fa1(t.gap_qty)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: MATRIX & SPECIAL WAREHOUSES */}
      {tab === 'matrix' && (
        <div className="space-y-4">
          {mat.loading && !mat.data ? (
            <div className="banner">در حال ساخت ماتریس توزیع انبارها…</div>
          ) : (
            <>
              <div className={CARD}>
                <div data-tour="inventory-matrix" className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="font-semibold text-sm text-white">ماتریس توزیع موجودی انبار × کالا (کارتن قابل فروش)</div>
                  <button
                    type="button"
                    onClick={() => {
                      const whs = mat.data?.warehouses ?? []
                      downloadCsv(
                        `inventory-matrix-${core}.csv`,
                        ['کد کالا', 'نام کالا', 'برند', 'جمع کل', ...whs.map((w) => w.warehouse_name)],
                        (mat.data?.rows ?? []).map((r) => [
                          r.product_code, r.product_name, r.brand, r.total_carton,
                          ...whs.map((w) => r.by_warehouse[w.warehouse_code] ?? 0),
                        ]),
                      )
                    }}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs bg-white/5 hover:bg-white/10 text-zinc-200"
                  >
                    <Download className="w-3.5 h-3.5" /> خروجی اکسل
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[440px]">
                  <table className="w-full text-xs text-right">
                    <thead className="text-zinc-400 border-b border-white/10 sticky top-0 bg-[var(--sr-bg-surface)]">
                      <tr>
                        <th className="py-2 px-2">کالا</th>
                        <th className="py-2 px-2">برند</th>
                        <th className="py-2 px-2">جمع</th>
                        {(mat.data?.warehouses ?? []).map((w) => (
                          <th key={w.warehouse_code} className="py-2 px-2 whitespace-nowrap">{w.warehouse_name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {(mat.data?.rows ?? []).map((r) => (
                        <tr key={r.product_code} className="hover:bg-white/5">
                          <td className="py-2 px-2 font-medium text-zinc-100 min-w-[200px]">{r.product_name}</td>
                          <td className="py-2 px-2 text-zinc-400">{r.brand || '—'}</td>
                          <td className="py-2 px-2 font-semibold text-violet-300">{fa1(r.total_carton)}</td>
                          {(mat.data?.warehouses ?? []).map((w) => {
                            const v = r.by_warehouse[w.warehouse_code]
                            return (
                              <td
                                key={w.warehouse_code}
                                className={`py-2 px-2 ${v > 0 ? 'text-zinc-100' : 'text-zinc-600'}`}
                              >
                                {v != null ? fa1(v) : '—'}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {(mat.data?.special_items?.length ?? 0) > 0 && (
                <div className={CARD}>
                  <div className="flex items-center gap-2 font-semibold text-sm text-white mb-3">
                    <PackageX className="w-4 h-4 text-rose-400" />
                    {core === 'kg'
                      ? 'اقلام انبارهای ویژه (غیرقابل فروش و قیمت قدیم)'
                      : 'اقلام انبارهای کارخانه، مرکزی پیام و امانی'}
                  </div>
                  <div className="overflow-x-auto max-h-[360px]">
                    <table className="w-full text-xs text-right">
                      <thead className="text-zinc-400 border-b border-white/10">
                        <tr>
                          <th className="py-2 px-2">انبار</th>
                          <th className="py-2 px-2">نوع</th>
                          <th className="py-2 px-2">نام کالا</th>
                          <th className="py-2 px-2">برند</th>
                          <th className="py-2 px-2">موجودی (واحد پایه)</th>
                          <th className="py-2 px-2">موجودی (کارتن)</th>
                          <th className="py-2 px-2">آخرین تاریخ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {mat.data.special_items.map((it, idx) => (
                          <tr key={`${it.warehouse_code}-${it.product_code}-${idx}`} className="hover:bg-white/5">
                            <td className="py-2 px-2 text-zinc-200">{it.warehouse_name}</td>
                            <td className="py-2 px-2 text-zinc-400">{KIND_LABELS[it.warehouse_kind] || it.warehouse_kind}</td>
                            <td className="py-2 px-2 font-medium text-zinc-100">{it.product_name}</td>
                            <td className="py-2 px-2 text-zinc-400">{it.brand || '—'}</td>
                            <td className="py-2 px-2 text-zinc-300">{fa(it.on_hand)} {it.main_unit}</td>
                            <td className="py-2 px-2 font-semibold text-amber-300">{fa1(it.on_hand_carton)}</td>
                            <td className="py-2 px-2 text-zinc-400">{it.stock_date || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
