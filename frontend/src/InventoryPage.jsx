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
import { useAppearance } from './AppearanceContext'
import { billions1, fa, fa1 } from './format'
import { IsometricWarehouseDeck } from './components/AntigravityPrimitives'

const CARD = 'sr-surface-card rounded-2xl p-4 min-w-0 max-w-full'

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
  critical: { label: 'بحرانی (<۷ روز)', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
  warning: { label: 'هشدار (۷-۱۵ روز)', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30' },
  healthy: { label: 'سالم', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  overstock: { label: 'بیش‌انباشت (>۶۰ روز)', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30' },
  dead: { label: 'راکد (بدون فروش ۳۰ر)', cls: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30' },
}

const AGING_BUCKETS = {
  slow_30_60: { label: 'کندگردش ۳۱–۶۰ روز', cls: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30' },
  slow_60_90: { label: 'کندگردش ۶۱–۹۰ روز', cls: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30' },
  dead_90_180: { label: 'راکد ۹۱–۱۸۰ روز', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30' },
  dead_180p: { label: 'راکد شدید +۱۸۰ روز', cls: 'bg-rose-700/20 text-rose-800 dark:text-rose-200 border-rose-600/40' },
  no_sale: { label: 'بدون فروش ثبت‌شده', cls: 'bg-zinc-500/15 text-zinc-700 dark:text-zinc-300 border-zinc-500/30' },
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
  const { isDark } = useAppearance()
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
  const agi = useApi('/inventory/aging', tab === 'aging' ? baseParams : null)
  const hist = useApi('/inventory/history', tab === 'overview' ? { core, ...(warehouseCode ? { warehouse_code: warehouseCode } : {}) } : null)

  const data = ov.data
  const filters = data?.filters ?? { warehouses: [], brands: [], main_groups: [] }
  const kpis = data?.kpis ?? {}
  const health = data?.health ?? {}

  if (ov.loading && !data) {
    return <div className="banner" dir="rtl">در حال بارگذاری موجودی انبارها…</div>
  }
  if (ov.error) {
    return <div className="banner err" dir="rtl">خطا در دریافت اطلاعات موجودی: {String(ov.error)}</div>
  }
  if (data && data.ready === false) {
    return (
      <div className={CARD} dir="rtl">
        <div className={`flex items-center gap-3 ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
          <Clock className="w-5 h-5 shrink-0" />
          <div>
            <div className="font-semibold">جدول موجودی انبارها هنوز همگام‌سازی نشده است</div>
            <div className="text-xs text-[var(--sr-text-secondary)] mt-1">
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

  const fieldCls = `w-full lg:w-auto min-w-0 max-w-full border rounded-xl px-3 py-1.5 text-xs sr-focus-ring transition-colors ${
    isDark
      ? 'bg-white/[0.06] border-white/12 text-slate-100'
      : 'bg-slate-50 border-slate-200 text-slate-800'
  }`
  const tblHeadCls = `border-b ${isDark ? 'text-slate-400 border-white/10' : 'text-slate-500 border-slate-200'}`
  const tblBodyCls = `divide-y ${isDark ? 'divide-white/5' : 'divide-slate-100'}`
  const tblRowHoverCls = isDark ? 'hover:bg-white/5' : 'hover:bg-slate-50'

  return (
    <div className="space-y-4 min-w-0" dir="rtl">
      {/* Header & Tabs */}
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
            isDark
              ? 'bg-violet-500/15 border-violet-500/30 text-violet-300'
              : 'bg-violet-50 border-violet-200 text-violet-700'
          }`}>
            <PackageSearch className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-base font-bold text-[var(--sr-text-primary)]">موجودی انبارها</h2>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                isDark
                  ? 'bg-white/10 border-white/10 text-slate-200'
                  : 'bg-slate-100 border-slate-200 text-slate-700'
              }`}>
                هسته: {core === 'ch' ? 'فروشگاه‌های زنجیره‌ای' : 'کوپا گستر (مویرگی)'}
              </span>
            </div>
            <div className="text-xs text-[var(--sr-text-secondary)] mt-0.5">
              {health.synced_at ? `آخرین همگام‌سازی: ${health.synced_at.replace('T', ' ')}` : 'مقادیر تعدادی به کارتن استاندارد (ضریب dim_product)'}
            </div>
          </div>
        </div>

        <div
          data-tour="inventory-tabs"
          className={`flex flex-wrap items-center gap-1 p-1 rounded-xl border w-full sm:w-auto ${
            isDark ? 'bg-black/30 border-white/10' : 'bg-slate-100 border-slate-200/80'
          }`}
        >
          {[
            ['overview', 'نمای کلی و انبارها'],
            ['coverage', 'پوشش موجودی و تارگت'],
            ['aging', 'رکود و عمر موجودی'],
            ['matrix', 'ماتریس توزیع و انبارهای ویژه'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === id
                  ? isDark
                    ? 'bg-violet-500/25 text-violet-200 border border-violet-400/40'
                    : 'bg-white text-violet-800 border border-slate-200 shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      <div className={`${CARD} grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-center gap-2.5`}>
        <div className="relative sm:col-span-2 lg:flex-1 lg:min-w-[200px] min-w-0">
          <Search className="w-4 h-4 text-[var(--sr-text-secondary)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی کد کالا، نام کالا یا برند…"
            aria-label="جستجوی کالا یا برند در انبار"
            className={`w-full border rounded-xl pr-9 pl-3 py-1.5 text-xs sr-focus-ring ${
              isDark
                ? 'bg-white/[0.06] border-white/12 text-white placeholder:text-slate-400'
                : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-500'
            }`}
          />
        </div>

        <select
          value={warehouseCode}
          onChange={(e) => setWarehouseCode(e.target.value)}
          aria-label="فیلتر انبار"
          className={`${fieldCls} sm:col-span-2`}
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
          aria-label="فیلتر برند"
          className={fieldCls}
        >
          <option value="">همه برندها</option>
          {filters.brands.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>

        <select
          value={mainGroup}
          onChange={(e) => setMainGroup(e.target.value)}
          aria-label="فیلتر گروه اصلی"
          className={fieldCls}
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
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border ${
              isDark
                ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
            }`}
          >
            پاک‌کردن فیلترها
          </button>
        )}
      </div>

      {/* Data Health Warning Strip */}
      {(health.negative_rows > 0 || health.unmapped_multiplier_skus > 0) && (
        <div className={`border rounded-2xl px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs ${
          isDark
            ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            : 'bg-amber-50 border-amber-300 text-amber-900'
        }`}>
          <div className="flex items-center gap-1.5 font-bold">
            <ShieldAlert className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-700'}`} />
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
              <div className="text-xs text-[var(--sr-text-secondary)]">موجودی قابل فروش (انبارهای فروش)</div>
              <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                {fa1(kpis.sellable_carton)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">کارتن</span>
              </div>
              <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">{fa(kpis.sku_count)} کد کالای فعال دارای موجودی</div>
            </div>

            <div className={CARD}>
              <div className="text-xs text-[var(--sr-text-secondary)]">ارزش تخمینی (به نرخ فروش اخیر)</div>
              <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{billions1(kpis.estimated_value_rial)}</div>
              <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">بر اساس میانگین نرخ فروش ۳۰ روز اخیر</div>
            </div>

            {core === 'kg' ? (
              <>
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">موجودی رزرو شده (سفارشات باز)</div>
                  <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {fa1(kpis.reserved_carton)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">کارتن</span>
                  </div>
                  <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">موجودی فیزیکی کل: {fa1(kpis.on_hand_carton)} کارتن</div>
                </div>
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">انبارهای ویژه (غیرقابل فروش / قیمت قدیم)</div>
                  <div className={`text-lg font-bold mt-1 tabular-nums ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                    {fa1(kpis.special_unsellable_carton)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">کارتن غیرقابل فروش</span>
                  </div>
                  <div className={`text-xs mt-1 ${isDark ? 'text-amber-300/90' : 'text-amber-700'}`}>قیمت قدیم: {fa1(kpis.special_old_price_carton)} کارتن</div>
                </div>
              </>
            ) : (
              <>
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">موجودی انبار مرکزی پیام / گیشا</div>
                  <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-cyan-300' : 'text-cyan-700'}`}>
                    {fa1(kpis.central_payam_carton)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">کارتن</span>
                  </div>
                  <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">ذخیره پشتیبانی زنجیره‌ای و مویرگی</div>
                </div>
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">موجودی انبارهای کارخانه ۱ و ۲</div>
                  <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {fa1(kpis.factory_carton)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">کارتن</span>
                  </div>
                  <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">محصول آماده تحویل از خط تولید</div>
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
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)]">
                  <Building2 className={`w-4 h-4 ${isDark ? 'text-violet-400' : 'text-violet-700'}`} />
                  تفکیک انبارها
                </div>
                <span className="text-xs text-[var(--sr-text-secondary)]">برای فیلتر روی ردیف کلیک کنید</span>
              </div>

              {/* Mobile card stack (<768px) */}
              <div className="md:hidden space-y-2">
                {(data?.by_warehouse ?? []).map((w) => {
                  const selected = warehouseCode === w.warehouse_code
                  return (
                    <button
                      key={w.warehouse_code}
                      type="button"
                      onClick={() => setWarehouseCode((prev) => (prev === w.warehouse_code ? '' : w.warehouse_code))}
                      className={`w-full text-right rounded-xl border p-3 space-y-2 transition-colors cursor-pointer ${
                        selected
                          ? isDark ? 'bg-violet-500/15 border-violet-400/45' : 'bg-violet-50 border-violet-300'
                          : isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50/80 border-slate-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--sr-text-primary)]">{w.warehouse_name}</span>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full shrink-0 ${
                          isDark ? 'bg-white/10 text-slate-300' : 'bg-white text-slate-600 border border-slate-200'
                        }`}>
                          {KIND_LABELS[w.warehouse_kind] || w.warehouse_kind}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[var(--sr-text-tertiary)] block">قابل فروش</span>
                          <b className={`tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(w.sellable_carton)} کارتن</b>
                        </div>
                        <div>
                          <span className="text-[var(--sr-text-tertiary)] block">ارزش تخمینی</span>
                          <b className={`tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{billions1(w.estimated_value_rial)}</b>
                        </div>
                        <div>
                          <span className="text-[var(--sr-text-tertiary)] block">تنوع کالا</span>
                          <span className="tabular-nums font-semibold">{fa(w.sku_count)}</span>
                        </div>
                        {core === 'kg' ? (
                          <div>
                            <span className="text-[var(--sr-text-tertiary)] block">رزرو</span>
                            <span className={`tabular-nums font-semibold ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{fa1(w.reserved_carton)}</span>
                          </div>
                        ) : (
                          <div>
                            <span className="text-[var(--sr-text-tertiary)] block">آخرین گردش</span>
                            <span className="tabular-nums">{w.last_stock_date || '—'}</span>
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className={tblHeadCls}>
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
                  <tbody className={tblBodyCls}>
                    {(data?.by_warehouse ?? []).map((w) => (
                      <tr
                        key={w.warehouse_code}
                        onClick={() => setWarehouseCode((prev) => (prev === w.warehouse_code ? '' : w.warehouse_code))}
                        className={`cursor-pointer transition-colors ${tblRowHoverCls} ${
                          warehouseCode === w.warehouse_code ? (isDark ? 'bg-violet-500/15' : 'bg-violet-50') : ''
                        }`}
                      >
                        <td className="py-2 px-2 font-medium text-[var(--sr-text-primary)]">{w.warehouse_name}</td>
                        <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{KIND_LABELS[w.warehouse_kind] || w.warehouse_kind}</td>
                        <td className="py-2 px-2 tabular-nums">{fa(w.sku_count)}</td>
                        <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(w.sellable_carton)}</td>
                        {core === 'kg' && <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{fa1(w.reserved_carton)}</td>}
                        <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{billions1(w.estimated_value_rial)}</td>
                        <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{w.last_stock_date || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Top Brands */}
            <div className={CARD}>
              <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)] mb-3">
                <Layers className={`w-4 h-4 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
                موجودی به تفکیک برند (۲۰ برند برتر)
              </div>

              {/* Mobile card stack (<768px) */}
              <div className="md:hidden space-y-2 max-h-[380px] overflow-y-auto">
                {(data?.by_brand ?? []).map((b) => {
                  const selected = brand === b.brand
                  return (
                    <button
                      key={b.brand}
                      type="button"
                      onClick={() => setBrand((prev) => (prev === b.brand ? '' : b.brand))}
                      className={`w-full text-right rounded-xl border p-3 transition-colors cursor-pointer ${
                        selected
                          ? isDark ? 'bg-emerald-500/15 border-emerald-400/45' : 'bg-emerald-50 border-emerald-300'
                          : isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50/80 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="text-xs font-bold text-[var(--sr-text-primary)]">{b.brand}</span>
                        <span className="text-xs text-[var(--sr-text-secondary)] tabular-nums">{fa(b.sku_count)} تنوع کالا</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                          قابل فروش: {fa1(b.sellable_carton)} کارتن
                        </span>
                        <span className={`font-semibold tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>
                          {billions1(b.estimated_value_rial)}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="hidden md:block overflow-x-auto max-h-[380px]">
                <table className="w-full text-xs text-right">
                  <thead className={tblHeadCls}>
                    <tr>
                      <th className="py-2 px-2">برند</th>
                      <th className="py-2 px-2">تنوع کالا</th>
                      <th className="py-2 px-2">قابل فروش (کارتن)</th>
                      <th className="py-2 px-2">ارزش تخمینی</th>
                    </tr>
                  </thead>
                  <tbody className={tblBodyCls}>
                    {(data?.by_brand ?? []).map((b) => (
                      <tr
                        key={b.brand}
                        onClick={() => setBrand((prev) => (prev === b.brand ? '' : b.brand))}
                        className={`cursor-pointer ${tblRowHoverCls} ${brand === b.brand ? (isDark ? 'bg-emerald-500/15' : 'bg-emerald-50') : ''}`}
                      >
                        <td className="py-2 px-2 font-medium text-[var(--sr-text-primary)]">{b.brand}</td>
                        <td className="py-2 px-2 text-[var(--sr-text-secondary)] tabular-nums">{fa(b.sku_count)}</td>
                        <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(b.sellable_carton)}</td>
                        <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{billions1(b.estimated_value_rial)}</td>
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
              <div className="text-sm font-semibold text-[var(--sr-text-primary)] mb-2">روند روزانه موجودی قابل فروش (اسنپ‌شات‌های ذخیره‌شده)</div>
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
                      <span className="text-[10px] text-[var(--sr-text-secondary)] mt-1">{String(pt.jdate_key).slice(4)}</span>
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
        <div className="space-y-4 min-w-0">
          {cov.loading && !cov.data ? (
            <div className="banner">در حال محاسبه پوشش موجودی و انطباق با تارگت…</div>
          ) : (
            <>
              {/* Status summary pills */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCovStatus('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs border cursor-pointer ${
                    covStatus === 'all'
                      ? isDark ? 'bg-white/15 border-white/30 text-white' : 'bg-slate-900 border-slate-900 text-white'
                      : isDark ? 'bg-black/30 border-white/10 text-slate-400' : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  همه کالاها
                </button>
                {Object.entries(COV_BADGES).map(([k, meta]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCovStatus(k)}
                    className={`px-3 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer ${
                      covStatus === k
                        ? meta.cls
                        : isDark ? 'bg-black/30 border-white/10 text-slate-400 hover:text-slate-200' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {meta.label}: {fa(cov.data?.summary?.[k] ?? 0)}
                  </button>
                ))}
              </div>

              {/* Coverage table */}
              <div data-tour="inventory-coverage" className={CARD}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)]">
                    <AlertTriangle className={`w-4 h-4 shrink-0 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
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
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs border cursor-pointer ${
                      isDark ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" /> خروجی اکسل
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[460px] w-full">
                  <table className="w-full text-xs text-right">
                    <thead className={`${tblHeadCls} sticky top-0 bg-[var(--sr-bg-surface)]`}>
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
                    <tbody className={tblBodyCls}>
                      {(cov.data?.items ?? []).map((r) => {
                        const badge = COV_BADGES[r.status] || COV_BADGES.healthy
                        return (
                          <tr key={r.product_code} className={tblRowHoverCls}>
                            <td className="py-2 px-2 font-mono text-[var(--sr-text-secondary)]">{r.product_code}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-primary)] font-medium">{r.product_name}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{r.brand || '—'}</td>
                            <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(r.sellable_carton)}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)] tabular-nums">{fa1(r.avg_daily_carton)}</td>
                            <td className="py-2 px-2 font-semibold tabular-nums">{r.days_of_supply != null ? fa1(r.days_of_supply) : '—'}</td>
                            {cov.data?.show_central && (
                              <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-cyan-300' : 'text-cyan-700'}`}>{fa1(r.central_sellable_carton)}</td>
                            )}
                            <td className="py-2 px-2">
                              <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] whitespace-nowrap ${badge.cls}`}>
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
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)] mb-3">
                    <Target className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                    انطباق موجودی با باقیمانده تارگت ماه جاری ({cov.data.latest_ym})
                  </div>
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-xs text-right">
                      <thead className={tblHeadCls}>
                        <tr>
                          <th className="py-2 px-2">{core === 'ch' ? 'دسته تارگت' : 'برند'}</th>
                          <th className="py-2 px-2">تارگت ماه (کارتن)</th>
                          <th className="py-2 px-2">فروش تا امروز</th>
                          <th className="py-2 px-2">باقیمانده تارگت</th>
                          <th className="py-2 px-2">موجودی قابل فروش</th>
                          <th className="py-2 px-2">کسری / مازاد</th>
                        </tr>
                      </thead>
                      <tbody className={tblBodyCls}>
                        {cov.data.target_readiness.map((t) => (
                          <tr key={t.label} className={tblRowHoverCls}>
                            <td className="py-2 px-2 font-medium text-[var(--sr-text-primary)]">{t.label}</td>
                            <td className="py-2 px-2 tabular-nums">{fa1(t.target_qty)}</td>
                            <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{fa1(t.sold_qty)}</td>
                            <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{fa1(t.remaining_target_qty)}</td>
                            <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(t.sellable_carton)}</td>
                            <td className="py-2 px-2">
                              <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                                t.sufficient
                                  ? isDark ? 'text-emerald-300' : 'text-emerald-700'
                                  : isDark ? 'text-rose-300' : 'text-rose-700'
                              }`}>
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

      {/* TAB: AGING & SLOW-MOVING STOCK */}
      {tab === 'aging' && (
        <div className="space-y-4 min-w-0">
          {agi.loading && !agi.data ? (
            <div className="banner">در حال محاسبه عمر موجودی و اقلام راکد…</div>
          ) : (
            <>
              <div data-tour="inventory-aging" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">سرمایه خوابیده در موجودی کند/راکد</div>
                  <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                    {billions1(agi.data?.summary?.total_slow_value_rial ?? 0)}
                  </div>
                  <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">
                    از کل {billions1(agi.data?.summary?.total_value_rial ?? 0)} ارزش موجودی قابل فروش ({fa1(agi.data?.summary?.slow_share_pct ?? 0)}٪)
                  </div>
                </div>
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">موجودی راکد (بیش از ۹۰ روز یا بدون فروش)</div>
                  <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>
                    {fa1(agi.data?.summary?.dead_carton ?? 0)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">کارتن</span>
                  </div>
                  <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">اقلامی که در ۹۰ روز اخیر فروش نداشته‌اند</div>
                </div>
                <div className={CARD}>
                  <div className="text-xs text-[var(--sr-text-secondary)]">اقلام راکد در فهرست</div>
                  <div className={`text-2xl font-bold mt-1 tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                    {fa(agi.data?.items?.length ?? 0)} <span className="text-xs font-normal text-[var(--sr-text-secondary)]">ردیف کالا×انبار</span>
                  </div>
                  <div className="text-xs text-[var(--sr-text-tertiary)] mt-1">بر اساس ارزش موجودی مرتب شده</div>
                </div>
              </div>

              {/* Aging bucket bars */}
              <div className={CARD}>
                <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)] mb-3">
                  <Clock className={`w-4 h-4 ${isDark ? 'text-violet-400' : 'text-violet-700'}`} />
                  تفکیک موجودی قابل فروش بر اساس عمر آخرین فروش (روز)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(agi.data?.buckets ?? []).map((b) => {
                    const meta = AGING_BUCKETS[b.key] || { label: b.label, cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30' }
                    return (
                      <div key={b.key} className="rounded-xl border p-3 min-w-0"
                        style={{ borderColor: 'var(--sr-border-subtle)', backgroundColor: 'var(--sr-bg-surface)' }}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className={`text-[11px] px-2 py-0.5 rounded-full border whitespace-nowrap ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 mt-1.5">
                          <span className="font-bold tabular-nums text-sm">{fa1(b.carton)} <span className="text-[11px] font-normal text-[var(--sr-text-secondary)]">کارتن</span></span>
                          <span className={`font-semibold tabular-nums text-xs ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>{billions1(b.value_rial)}</span>
                        </div>
                        <div className="text-[11px] text-[var(--sr-text-tertiary)] mt-1">{fa(b.rows)} ردیف کالا×انبار</div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Slow / dead items table */}
              <div className={CARD}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)]">
                    <AlertTriangle className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                    فهرست اقلام کندگردش و راکد (بیش از ۳۰ روز بدون فروش)
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        `inventory-aging-${core}.csv`,
                        ['کد کالا', 'نام کالا', 'برند', 'انبار', 'قابل فروش (کارتن)', 'ارزش (ریال)', 'آخرین فروش', 'عمر (روز)', 'وضعیت'],
                        (agi.data?.items ?? []).map((r) => [
                          r.product_code, r.product_name, r.brand, r.warehouse_name,
                          r.sellable_carton, r.value_rial, r.last_sale_jdate ?? '', r.age_days ?? '',
                          AGING_BUCKETS[r.bucket]?.label || r.bucket,
                        ]),
                      )
                    }
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs border cursor-pointer ${
                      isDark ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" /> خروجی اکسل
                  </button>
                </div>
                {(agi.data?.items?.length ?? 0) === 0 ? (
                  <div className="text-xs text-[var(--sr-text-secondary)] py-6 text-center">
                    هیچ کالای کندگردش یا راکدی در محدوده فیلتر فعلی یافت نشد.
                  </div>
                ) : (
                  <div className="overflow-x-auto max-h-[460px] w-full">
                    <table className="w-full text-xs text-right">
                      <thead className={`${tblHeadCls} sticky top-0 bg-[var(--sr-bg-surface)]`}>
                        <tr>
                          <th className="py-2 px-2">کد</th>
                          <th className="py-2 px-2">نام کالا</th>
                          <th className="py-2 px-2">برند</th>
                          <th className="py-2 px-2">انبار</th>
                          <th className="py-2 px-2">قابل فروش (کارتن)</th>
                          <th className="py-2 px-2">ارزش</th>
                          <th className="py-2 px-2">آخرین فروش</th>
                          <th className="py-2 px-2">عمر (روز)</th>
                          <th className="py-2 px-2">وضعیت</th>
                        </tr>
                      </thead>
                      <tbody className={tblBodyCls}>
                        {(agi.data?.items ?? []).map((r) => {
                          const meta = AGING_BUCKETS[r.bucket] || { label: r.bucket, cls: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30' }
                          return (
                            <tr key={`${r.product_code}-${r.warehouse_code}`} className={tblRowHoverCls}>
                              <td className="py-2 px-2 font-mono text-[var(--sr-text-secondary)]">{r.product_code}</td>
                              <td className="py-2 px-2 text-[var(--sr-text-primary)] font-medium">{r.product_name}</td>
                              <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{r.brand || '—'}</td>
                              <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{r.warehouse_name}</td>
                              <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(r.sellable_carton)}</td>
                              <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{billions1(r.value_rial)}</td>
                              <td className="py-2 px-2 text-[var(--sr-text-secondary)] tabular-nums">{r.last_sale_jdate || '—'}</td>
                              <td className="py-2 px-2 font-semibold tabular-nums">{r.age_days != null ? fa(r.age_days) : '—'}</td>
                              <td className="py-2 px-2">
                                <span className={`inline-block px-2 py-0.5 rounded-full border text-[11px] whitespace-nowrap ${meta.cls}`}>
                                  {meta.label}
                                </span>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Slow value by brand */}
              {(agi.data?.by_brand?.length ?? 0) > 0 && (
                <div className={CARD}>
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)] mb-3">
                    <Layers className={`w-4 h-4 ${isDark ? 'text-amber-400' : 'text-amber-600'}`} />
                    سرمایه خوابیده بر اساس برند (اقلام کندگردش و راکد)
                  </div>
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-xs text-right">
                      <thead className={tblHeadCls}>
                        <tr>
                          <th className="py-2 px-2">برند</th>
                          <th className="py-2 px-2">تعداد کالا</th>
                          <th className="py-2 px-2">کارتن راکد/کند</th>
                          <th className="py-2 px-2">ارزش (ریال)</th>
                        </tr>
                      </thead>
                      <tbody className={tblBodyCls}>
                        {agi.data.by_brand.map((b) => (
                          <tr key={b.brand} className={tblRowHoverCls}>
                            <td className="py-2 px-2 font-medium text-[var(--sr-text-primary)]">{b.brand}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)] tabular-nums">{fa(b.sku_count)}</td>
                            <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{fa1(b.carton)}</td>
                            <td className={`py-2 px-2 tabular-nums ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>{billions1(b.value_rial)}</td>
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
        <div className="space-y-4 min-w-0">
          {mat.loading && !mat.data ? (
            <div className="banner">در حال ساخت ماتریس توزیع انبارها…</div>
          ) : (
            <>
              <div className={CARD}>
                <div data-tour="inventory-matrix" className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="font-semibold text-sm text-[var(--sr-text-primary)]">ماتریس توزیع موجودی انبار × کالا (کارتن قابل فروش)</div>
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
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs border cursor-pointer ${
                      isDark ? 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" /> خروجی اکسل
                  </button>
                </div>
                <div className="overflow-x-auto max-h-[440px] w-full">
                  <table className="w-full text-xs text-right">
                    <thead className={`${tblHeadCls} sticky top-0 bg-[var(--sr-bg-surface)]`}>
                      <tr>
                        <th className="py-2 px-2">کالا</th>
                        <th className="py-2 px-2">برند</th>
                        <th className="py-2 px-2">جمع</th>
                        {(mat.data?.warehouses ?? []).map((w) => (
                          <th key={w.warehouse_code} className="py-2 px-2 whitespace-nowrap">{w.warehouse_name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className={tblBodyCls}>
                      {(mat.data?.rows ?? []).map((r) => (
                        <tr key={r.product_code} className={tblRowHoverCls}>
                          <td className="py-2 px-2 font-medium text-[var(--sr-text-primary)] min-w-[200px]">{r.product_name}</td>
                          <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{r.brand || '—'}</td>
                          <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>{fa1(r.total_carton)}</td>
                          {(mat.data?.warehouses ?? []).map((w) => {
                            const v = r.by_warehouse[w.warehouse_code]
                            return (
                              <td
                                key={w.warehouse_code}
                                className={`py-2 px-2 tabular-nums ${
                                  v > 0 ? 'text-[var(--sr-text-primary)]' : 'text-[var(--sr-text-tertiary)]'
                                }`}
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
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--sr-text-primary)] mb-3">
                    <PackageX className={`w-4 h-4 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
                    {core === 'kg'
                      ? 'اقلام انبارهای ویژه (غیرقابل فروش و قیمت قدیم)'
                      : 'اقلام انبارهای کارخانه، مرکزی پیام و امانی'}
                  </div>
                  <div className="overflow-x-auto max-h-[360px] w-full">
                    <table className="w-full text-xs text-right">
                      <thead className={tblHeadCls}>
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
                      <tbody className={tblBodyCls}>
                        {mat.data.special_items.map((it, idx) => (
                          <tr key={`${it.warehouse_code}-${it.product_code}-${idx}`} className={tblRowHoverCls}>
                            <td className="py-2 px-2 text-[var(--sr-text-primary)]">{it.warehouse_name}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{KIND_LABELS[it.warehouse_kind] || it.warehouse_kind}</td>
                            <td className="py-2 px-2 font-medium text-[var(--sr-text-primary)]">{it.product_name}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{it.brand || '—'}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)] tabular-nums">{fa(it.on_hand)} {it.main_unit}</td>
                            <td className={`py-2 px-2 font-semibold tabular-nums ${isDark ? 'text-amber-300' : 'text-amber-700'}`}>{fa1(it.on_hand_carton)}</td>
                            <td className="py-2 px-2 text-[var(--sr-text-secondary)]">{it.stock_date || '—'}</td>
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
