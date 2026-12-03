import { useEffect, useRef, useState } from 'react'
import { Calendar, CircleDollarSign, RotateCcw, ShoppingBag, TrendingUp, Users } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa } from './format'
import { AppleCard, AppleKpiCard, pct, rial, Status, Table } from './ui'

const faDate = (k) => (/^\d{8}$/.test(String(k)) ? `${String(k).slice(0, 4)}/${String(k).slice(4, 6)}/${String(k).slice(6)}` : k)

export const INACTIVE_PAGE_SIZE = 50
export const INACTIVE_DAYS = [['30', '۳۰ روز'], ['45', '۴۵ روز'], ['60', '۶۰ روز'], ['90', '۹۰ روز']]

function ProfileLink({ onClick, children }) {
  const { isDark } = useAppearance()
  return (
    <button
      type="button"
      className={`font-semibold text-right transition-colors cursor-pointer ${
        isDark ? 'text-[#0A84FF] hover:text-[#60A5FA] hover:underline' : 'text-[#0A84FF] hover:underline'
      }`}
      onClick={(e) => { e.stopPropagation(); onClick() }}
    >
      {children}
    </button>
  )
}

export function PotentialCustomersPage({ p, openCustomer, openVisitor }) {
  const { isDark } = useAppearance()
  const [days, setDays] = useState('60')
  const { month: _m, start: _s, end: _e, v: _v, ...query } = p
  const r = useApi('/potential-customers', { ...query, days, limit: 500, v: p.v })
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {/* Apple Glass Floating Filter Bar */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <span className="text-xs font-bold text-[var(--text-secondary)]">بازهٔ بررسی:</span>
          <div className="glass-inset flex items-center gap-1 p-1 rounded-full flex-wrap">
            {INACTIVE_DAYS.map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setDays(v)}
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  days === v
                    ? 'bg-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/25'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Status state={r}>{(j) => {
        if (!j.available) return <div className="glass-inset rounded-2xl bg-[#FF9F0A]/10 border-[#FF9F0A]/25 p-4 text-xs text-[#FF9F0A]">{j.reason}</div>
        const low = j.low_frequency
        const lapsed = j.lapsed
        const rows = (items) => items.map((x) => ({ ...x }))
        return (
          <>
            {/* 4 Compact Apple Glass KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard
                label="مشتری در حال بازگشت"
                value={fa(lapsed.count)}
                unit={`خرید بین ${faDate(j.lapse_start.replace(/\//g, ''))} تا قبل از بازه`}
                icon={RotateCcw}
                tone="teal"
              />
              <AppleKpiCard
                label="فروش قبلی بازگشتی‌ها"
                value={rial(lapsed.sales_rial)}
                unit="ریال · فروش عادی"
                icon={CircleDollarSign}
                tone="green"
              />
              <AppleKpiCard
                label="مشتری کم‌خرید فعال"
                value={fa(low.count)}
                unit={`تا ${fa(j.max_invoices)} فاکتور در بازهٔ بررسی`}
                icon={Users}
                tone="amber"
              />
              <AppleKpiCard
                label="فروش این گروه در بازه"
                value={rial(low.sales_rial)}
                unit="ریال · فروش عادی در بازه"
                icon={ShoppingBag}
                tone="blue"
              />
            </div>

            <AppleCard
              title="مشتریان در حال بازگشت"
              subtitle="آخرین خرید قبل از بازه، ولی در بازهٔ اخیر‌تر (پیش از این بازه) · با کلیک روی ردیف، پروفایل باز می‌شود"
              badge={`${lapsed.items?.length ?? 0} مشتری`}
            >
              <Table name="مشتریان-در-حال-بازگشت" rows={rows(lapsed.items)} pageSize={INACTIVE_PAGE_SIZE} onRow={(x) => openCustomer(x.code)} columns={[
                { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                { label: 'کد مشتری', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
                { label: 'مشتری', render: (x) => <ProfileLink onClick={() => openCustomer(x.code)}>{x.name ?? x.code}</ProfileLink>, value: (x) => String(x.name ?? '') },
                { label: 'ویزیتور', render: (x) => (x.visitor_code ? <ProfileLink onClick={() => openVisitor(x.visitor_code)}>{x.visitor ?? x.visitor_code}</ProfileLink> : '—'), value: (x) => String(x.visitor ?? '') },
                { label: 'شعبه', render: (x) => x.branch ?? '—', value: (x) => String(x.branch ?? '') },
                { label: 'آخرین خرید', render: (x) => <span className="tabular-nums">{x.last_purchase}</span>, value: (x) => x.last_purchase },
                { label: 'روز بدون خرید', render: (x) => <span className="tabular-nums">{fa(x.days_since)}</span>, value: (x) => x.days_since },
                { label: 'تعداد فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoices)}</span>, value: (x) => x.invoices },
                { label: 'فروش قبلی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
              ]} />
            </AppleCard>

            <AppleCard
              title="مشتریان کم‌خرید فعال"
              subtitle={`خرید در بازه با حداکثر ${fa(j.max_invoices)} فاکتور · با کلیک روی ردیف، پروفایل باز می‌شود`}
              badge={`${low.items?.length ?? 0} مشتری`}
            >
              <Table name="مشتریان-کم-خرید" rows={rows(low.items)} pageSize={INACTIVE_PAGE_SIZE} onRow={(x) => openCustomer(x.code)} columns={[
                { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                { label: 'کد مشتری', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
                { label: 'مشتری', render: (x) => <ProfileLink onClick={() => openCustomer(x.code)}>{x.name ?? x.code}</ProfileLink>, value: (x) => String(x.name ?? '') },
                { label: 'ویزیتور', render: (x) => (x.visitor_code ? <ProfileLink onClick={() => openVisitor(x.visitor_code)}>{x.visitor ?? x.visitor_code}</ProfileLink> : '—'), value: (x) => String(x.visitor ?? '') },
                { label: 'شعبه', render: (x) => x.branch ?? '—', value: (x) => String(x.branch ?? '') },
                { label: 'فاکتور در بازه', render: (x) => <span className="tabular-nums">{fa(x.window_invoices)}</span>, value: (x) => x.window_invoices },
                { label: 'فروش در بازه (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.window_sales_rial)}</span>, value: (x) => x.window_sales_rial },
                { label: 'آخرین خرید', render: (x) => <span className="tabular-nums">{x.last_purchase}</span>, value: (x) => x.last_purchase },
                { label: 'فروش کل (ریال)', render: (x) => <span className="tabular-nums">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
              ]} />
            </AppleCard>
          </>
        )
      }}</Status>
    </div>
  )
}

export function InactiveCustomersPage({ p, openCustomer, openVisitor }) {
  const { isDark } = useAppearance()
  const [days, setDays] = useState('60')
  const [selVisitor, setSelVisitor] = useState(null)
  const listRef = useRef(null)
  useEffect(() => {
    if (selVisitor !== null) listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selVisitor])
  const { month: _m, start: _s, end: _e, v: _v, ...query } = p
  const r = useApi('/inactive-customers', { ...query, days, limit: 500, v: p.v })
  const exportQs = new URLSearchParams(Object.entries({ ...query, days }).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : v ? [[k, v]] : []))).toString()
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {/* Apple Glass Floating Filter Bar */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <span className="text-xs font-bold text-[var(--text-secondary)]">بازه بدون خرید:</span>
          <div className="glass-inset flex items-center gap-1 p-1 rounded-full flex-wrap">
            {INACTIVE_DAYS.map(([v, label]) => (
              <button
                key={v}
                type="button"
                onClick={() => setDays(v)}
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  days === v
                    ? 'bg-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/25'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <a
          className={`glass-pill px-4 py-2 rounded-full text-xs font-bold transition-all flex items-center gap-1.5 hover:bg-[#0A84FF]/10 ${posText}`}
          href={`/api/inactive-customers/export?${exportQs}`}
          download
        >
          <span>📥 خروجی Excel</span>
        </a>
      </div>

      <Status state={r}>{(j) => {
        if (!j.available) return <div className="glass-inset rounded-2xl bg-[#FF9F0A]/10 border-[#FF9F0A]/25 p-4 text-xs text-[#FF9F0A]">{j.reason}</div>
        return (
          <>
            {/* 4 Compact Apple Glass KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard
                label="مشتری غیرفعال"
                value={fa(j.inactive_customers)}
                unit={`از ${fa(j.total_customers)} مشتری دارای سابقه`}
                icon={Users}
                tone="red"
              />
              <AppleKpiCard
                label="درصد غیرفعال"
                value={pct(j.inactive_percent, 1)}
                unit="از کل مشتریان دارای سابقه"
                icon={TrendingUp}
                tone="amber"
              />
              <AppleKpiCard
                label="فروش قبلی این مشتریان"
                value={rial(j.lost_sales_rial)}
                unit="ریال · فروش عادی تا قبل از بازه"
                icon={CircleDollarSign}
                tone="teal"
              />
              <AppleKpiCard
                label="بازهٔ بررسی"
                value={`${fa(j.days)} روز`}
                unit={`${faDate(j.window_start.replace(/\//g, ''))} تا ${faDate(j.as_of.replace(/\//g, ''))}`}
                icon={Calendar}
                tone="blue"
              />
            </div>

            {/* Visitor Breakdown Table Bento */}
            <AppleCard
              title="ویزیتورها با بیشترین مشتری غیرفعال"
              subtitle="ویزیتور = آخرین ویزیتور خرید مشتری · برای فیلتر مشتریان، روی تعداد کلیک کنید"
              badge={`${j.by_visitor?.length ?? 0} ویزیتور`}
            >
              <Table name="غیرفعال-ویزیتور" rows={j.by_visitor} pageSize={INACTIVE_PAGE_SIZE} onRow={(x) => x.code && openVisitor(x.code)} columns={[
                { label: 'کد', render: (x) => <span className="tabular-nums">{x.code ?? '—'}</span>, value: (x) => String(x.code ?? '') },
                { label: 'ویزیتور', render: (x) => <span className="font-semibold text-[var(--text-primary)]">{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
                { label: 'مشتری غیرفعال', render: (x) => <ProfileLink onClick={() => setSelVisitor(x.code ?? '')}><span className="tabular-nums">{fa(x.customers)}</span></ProfileLink>, value: (x) => x.customers },
                { label: 'فروش قبلی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
              ]} />
            </AppleCard>

            {/* Selected Visitor Inactive List */}
            {selVisitor !== null && (() => {
              const v = j.by_visitor.find((x) => String(x.code ?? '') === selVisitor)
              if (!v) return null
              const visitorItems = v.items ?? (j.items ?? []).filter((x) => String(x.visitor_code ?? '') === selVisitor)
              return (
                <div ref={listRef}>
                  <AppleCard
                    title={`مشتریان غیرفعال ویزیتور: ${v.name ?? v.code ?? ''}`}
                    subtitle={`${fa(v.customers)} مشتری · با کلیک روی ردیف، پروفایل مشتری باز می‌شود`}
                    badge="فیلتر ویزیتور"
                    action={
                      <button
                        type="button"
                        onClick={() => setSelVisitor(null)}
                        className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:bg-[#FF453A]/15 hover:text-[#FF453A] transition-colors cursor-pointer"
                      >
                        بستن فیلتر ✕
                      </button>
                    }
                  >
                    <Table name={`غیرفعال-ویزیتور-${selVisitor || 'بدون-کد'}`} rows={visitorItems} pageSize={INACTIVE_PAGE_SIZE} onRow={(x) => openCustomer(x.code)} columns={[
                      { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                      { label: 'کد مشتری', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
                      { label: 'مشتری', render: (x) => <ProfileLink onClick={() => openCustomer(x.code)}>{x.name ?? x.code}</ProfileLink>, value: (x) => String(x.name ?? '') },
                      { label: 'شعبه', render: (x) => x.branch ?? '—', value: (x) => String(x.branch ?? '') },
                      { label: 'روز بدون خرید', render: (x) => <span className="tabular-nums">{fa(x.days_since)}</span>, value: (x) => x.days_since },
                      { label: 'تعداد فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoices)}</span>, value: (x) => x.invoices },
                      { label: 'فروش قبلی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                    ]} />
                  </AppleCard>
                </div>
              )
            })()}

            {Array.isArray(j.by_route) && j.by_route.length > 0 && (
              <AppleCard
                title="مسیرهای توزیع (Route) با بیشترین مشتری غیرفعال"
                subtitle="کمک به هدایت روزانه ویزیتور بر اساس شماره مسیر ثبت‌شده"
                badge={`${j.by_route.length} مسیر`}
              >
                <Table name="غیرفعال-مسیر" rows={j.by_route} pageSize={10} columns={[
                  { label: 'شماره مسیر', render: (x) => <b className="font-bold tabular-nums">{x.route_no}</b>, value: (x) => x.route_no },
                  { label: 'مشتری غیرفعال', render: (x) => <span className="tabular-nums">{fa(x.customers)}</span>, value: (x) => x.customers },
                  { label: 'فروش قبلی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                ]} />
              </AppleCard>
            )}

            {/* Master Inactive Customers Table Bento */}
            <AppleCard
              title="فهرست جامع مشتریان غیرفعال"
              subtitle="مرتب‌شده بر اساس بیشترین فروش قبلی · با کلیک روی ردیف، پروفایل مشتری باز می‌شود"
              badge={`${j.items?.length ?? 0} مشتری`}
            >
              <Table name={`مشتریان-غیرفعال-${days}روز`} rows={j.items} pageSize={INACTIVE_PAGE_SIZE} onRow={(x) => openCustomer(x.code)} columns={[
                { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                { label: 'کد مشتری', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
                { label: 'مشتری', render: (x) => <ProfileLink onClick={() => openCustomer(x.code)}>{x.name ?? x.code}</ProfileLink>, value: (x) => String(x.name ?? '') },
                { label: 'ویزیتور', render: (x) => (x.visitor_code ? <ProfileLink onClick={() => openVisitor(x.visitor_code)}>{x.visitor ?? x.visitor_code}</ProfileLink> : '—'), value: (x) => String(x.visitor ?? '') },
                { label: 'شعبه', render: (x) => x.branch ?? '—', value: (x) => String(x.branch ?? '') },
                { label: 'شهر', render: (x) => x.city ?? '—', value: (x) => String(x.city ?? '') },
                { label: 'مسیر', render: (x) => <span className="tabular-nums">{x.route_no ?? '—'}</span>, value: (x) => String(x.route_no ?? '') },
                { label: 'گرید', render: (x) => x.grade ?? '—', value: (x) => String(x.grade ?? '') },
                { label: 'آخرین خرید', render: (x) => <span className="tabular-nums">{x.last_purchase}</span>, value: (x) => x.last_purchase },
                { label: 'روز بدون خرید', render: (x) => <span className="tabular-nums">{fa(x.days_since)}</span>, value: (x) => x.days_since },
                { label: 'تعداد فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoices)}</span>, value: (x) => x.invoices },
                { label: 'فروش قبلی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'میانگین فاکتور (ریال)', render: (x) => <span className="tabular-nums">{x.avg_invoice_rial == null ? '—' : rial(x.avg_invoice_rial)}</span>, value: (x) => x.avg_invoice_rial },
                { label: 'سهم از فروش قبلی', render: (x) => <span className="tabular-nums">{pct(x.share, 1)}</span>, value: (x) => x.share * 100, unit: '٪' },
              ]} />
            </AppleCard>
          </>
        )
      }}</Status>
    </div>
  )
}
