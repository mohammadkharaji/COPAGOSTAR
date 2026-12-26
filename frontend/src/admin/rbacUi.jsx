import { useMemo, useState } from 'react'
import { Award, BarChart3, Layers, MessageSquare, ShieldCheck, TrendingUp, Users } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { NAV } from '../ExecutiveDashboard'

export const PAGE_LABEL = Object.fromEntries(NAV.map(([id, label]) => [id, label]))

export const PERMISSION_GROUPS = [
  {
    id: 'sales',
    title: 'فروش و عملکرد',
    icon: TrendingUp,
    items: [
      { id: 'overview', label: 'نمای کلی' },
      { id: 'trend', label: 'روند روزانه' },
      { id: 'monthly', label: 'روند ماهانه' },
      { id: 'growth', label: 'آنالیز رشد و افت' },
      { id: 'target', label: 'تارگت' },
    ],
  },
  {
    id: 'branches_products',
    title: 'شعب، کالا و پارتو',
    icon: BarChart3,
    items: [
      { id: 'branch', label: 'شعب و مناطق' },
      { id: 'product', label: 'کالا و برند' },
      { id: 'business_managers', label: 'گزارش مدیران بیزینس' },
      { id: 'profile', label: 'پروفایل شعبه' },
      { id: 'pareto', label: 'تحلیل پارتو' },
      { id: 'returns', label: 'برگشتی حواله' },
      { id: 'quantity', label: 'تحلیل تعداد کالا' },
      { id: 'inventory', label: 'موجودی انبارها' },
    ],
  },
  {
    id: 'customers_invoices',
    title: 'مشتریان و فاکتورها',
    icon: Users,
    items: [
      { id: 'customer_status', label: 'تحلیل وضعیت مشتریان دیتابیس' },
      { id: 'customer_metrics', label: 'آنالیز شاخصهای خرید مشتریان' },
      { id: 'vip_customers', label: 'مشتریان VIP' },
      { id: 'inactive', label: 'مشتریان غیرفعال' },
      { id: 'potential', label: 'مشتریان بالقوه' },
      { id: 'invoice', label: 'تحلیل فاکتور' },
      { id: 'customer', label: 'پروفایل مشتری' },
      { id: 'visitor', label: 'پروفایل ویزیتور' },
      { id: 'supervisor', label: 'پروفایل سرپرست' },
    ],
  },
  {
    id: 'clubs',
    title: 'باشگاه‌ها',
    icon: Award,
    items: [
      { id: 'club_b2b', label: 'Customer Club' },
      { id: 'club_visitor', label: 'Sales Power Club' },
    ],
  },
  {
    id: 'utility',
    title: 'امکانات و پشتیبانی',
    icon: MessageSquare,
    items: [
      { id: 'knowledge_base', label: 'پایگاه دانش' },
      { id: 'tickets', label: 'تیکت‌ها' },
      { id: 'chat', label: 'دستیار هوشمند' },
    ],
  },
  {
    id: 'system',
    title: 'سیستم و مدیریت',
    icon: ShieldCheck,
    items: [
      { id: 'health', label: 'سلامت داده', requiresAdmin: true },
      { id: 'admin', label: 'مدیریت کاربران و نقش‌ها', requiresAdmin: true, isAdminFlag: true },
    ],
  },
]

export const SCOPE_LABEL = {
  all: 'همهٔ داده‌ها',
  branch: 'شعبه‌های تعیین‌شده',
  office: 'دفترهای تعیین‌شده',
  supervisor: 'سرپرست‌های تعیین‌شده',
}

export const SCOPE_HINT = {
  all: 'کاربر همهٔ ردیف‌های داده را در هسته‌های مجاز می‌بیند.',
  branch: 'هر کاربر فقط داده‌های شعبه‌هایی را می‌بیند که برایش انتخاب می‌شود.',
  office: 'هر کاربر فقط داده‌های دفترهای انتخاب‌شده را می‌بیند؛ شعبهٔ تهران چند دفتر دارد (غرب، شرق، جنوب، حومه…) و هر دفتر مدیر خودش را دارد.',
  supervisor: 'هر کاربر فقط داده‌های سرپرست‌هایی را می‌بیند که برایش انتخاب می‌شود.',
}

export const CHAIN_SCOPE_LABEL = {
  all: 'همهٔ داده‌های زنجیره‌ای',
  branch: 'واحد / شعبهٔ زنجیره‌ای تعیین‌شده',
  supervisor: 'سرپرست زنجیره‌ای تعیین‌شده',
}

export const CHAIN_SCOPE_HINT = {
  all: 'کاربر همهٔ داده‌های فروش زنجیره‌ای را می‌بیند.',
  branch: 'هر کاربر فقط داده‌های واحدهای (شعب) زنجیره‌ای انتخاب‌شده را می‌بیند.',
  supervisor: 'هر کاربر فقط داده‌های سرپرست‌های زنجیره‌ای انتخاب‌شده را می‌بیند.',
}

export const SHARED_ROLE_NAMES = new Set(['مدیرعامل', 'مدیر عامل', 'معاونت فروش', 'مدیر بیزینس', 'دستیار بیزینس'])

export const isSharedRoleName = (name) => SHARED_ROLE_NAMES.has(String(name ?? '').trim().replace(/\s+/g, ' '))

export const isChainOnlyRole = (r) => Boolean(r && !r.is_admin && Array.isArray(r.cores) && r.cores.length === 1 && r.cores[0] === 'ch')

export const isSharedRole = (r) => Boolean(r && (r.is_admin || (Array.isArray(r.cores) && r.cores.includes('kg') && r.cores.includes('ch'))))

export const isChainOnlyUser = (u, roleOf) => {
  if (!u) return false
  if (Array.isArray(u.cores)) return !u.is_admin && u.cores.length === 1 && u.cores[0] === 'ch'
  return isChainOnlyRole(roleOf?.(u.role_id))
}

export const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

export function Checks({ items, value, onChange, label }) {
  const { isDark } = useAppearance()
  return (
    <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto p-1" role="group" aria-label={label}>
      {items.map(([id, text, hint]) => {
        const checked = value.includes(id)
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(toggleIn(value, id))}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors text-right flex items-center gap-2 cursor-pointer ${
              checked
                ? isDark
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400 font-bold'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
                : isDark
                ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                : 'bg-[#F5F5F7] border-black/[0.04] text-[#1D1D1F] hover:bg-[#E8E8ED]'
            }`}
          >
            <span className={`w-3.5 h-3.5 rounded-md flex items-center justify-center text-xs ${
              checked ? 'bg-emerald-500 text-white font-bold' : isDark ? 'border border-white/20 bg-white/5' : 'border border-black/[0.2] bg-white'
            }`}>
              {checked && '✓'}
            </span>
            <span>{text}</span>
            {hint && <small className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>({hint})</small>}
          </button>
        )
      })}
    </div>
  )
}

export function ScopePicker({
  mode,
  roleName = '',
  options,
  branches,
  supervisors,
  offices,
  regionalManager = '',
  onBranches,
  onSupervisors,
  onOffices,
  onRegionalManager,
  scopeHints = SCOPE_HINT,
  branchNoun = 'شعبه',
}) {
  const { isDark } = useAppearance()
  const [q, setQ] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [officeBranch, setOfficeBranch] = useState('')
  const isRegionalManagerRole = String(roleName || '').trim().replace(/\s+/g, ' ') === 'مدیر ناحیه'
  const regionalManagers = useMemo(() => options.regional_managers ?? [], [options.regional_managers])
  const people = useMemo(() => {
    const byName = new Map()
    ;(options.supervisors ?? []).forEach(({ name, branch }) => {
      const e = byName.get(name) ?? { name, branches: [] }
      if (branch && !e.branches.includes(branch)) e.branches.push(branch)
      byName.set(name, e)
    })
    return [...byName.values()]
  }, [options.supervisors])
  if (!mode) return <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>برای تعیین دامنهٔ داده، ابتدا نقش را انتخاب کنید.</p>
  if (mode === 'all') return <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{scopeHints.all}</p>
  if (mode === 'branch') {
    if (isRegionalManagerRole) {
      const selectedRm = regionalManagers.find((r) => r.name === regionalManager)
      return (
        <div className="space-y-3">
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
            با انتخاب نام مدیر ناحیه، تمام شعبه‌های زیرمجموعهٔ او به‌صورت خودکار انتخاب می‌شوند و دسترسی کاربر محدود به همان ناحیه خواهد بود.
          </p>
          {regionalManagers.length > 0 ? (
            <>
              <select
                aria-label="انتخاب مدیر ناحیه"
                value={regionalManager}
                onChange={(e) => {
                  const rmName = e.target.value
                  const match = regionalManagers.find((r) => r.name === rmName)
                  const autoBranches = match ? match.branches : []
                  if (onRegionalManager) {
                    onRegionalManager(rmName, autoBranches)
                  } else {
                    onBranches(autoBranches)
                  }
                }}
                className={`w-full sm:w-80 rounded-xl px-3 py-2 text-xs border focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100'
                    : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              >
                <option value="">انتخاب مدیر ناحیه…</option>
                {regionalManagers.map((rm) => (
                  <option key={rm.name} value={rm.name}>
                    {rm.name} ({fa(rm.branches.length)} شعبه)
                  </option>
                ))}
              </select>
              {branches.length > 0 ? (
                <div className="space-y-1.5">
                  <p className="text-xs text-emerald-400 font-semibold">
                    {selectedRm ? `ناحیهٔ «${selectedRm.name}» — ` : ''}
                    {fa(branches.length)} شعبه زیرمجموعه به‌صورت خودکار انتخاب شد:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {branches.map((b) => (
                      <span
                        key={b}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                          isDark
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-amber-700 bg-amber-500/10 p-3 rounded-xl" role="status">
                  لطفاً یک مدیر ناحیه انتخاب کنید تا شعبه‌های زیرمجموعه به‌صورت خودکار تخصیص داده شوند.
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2">
              <div className="text-xs text-amber-700 bg-amber-500/10 p-3 rounded-xl" role="status">
                فایل پرسنل (اطلاعات مدیران ناحیه) هنوز در صفحه سلامت داده بارگزاری نشده است؛ برای تخصیص خودکار شعب، ابتدا فایل پرسنل را بارگزاری کنید.
              </div>
              {branches.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {branches.map((b) => (
                    <span
                      key={b}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        isDark
                          ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      }`}
                    >
                      {b}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )
    }
    const list = options.branches ?? []
    return (
      <div className="space-y-3">
        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{scopeHints.branch}</p>
        {!list.length && <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>فهرست {branchNoun}‌ها هنوز از داده خوانده نشده است.</p>}
        <Checks items={list.map((b) => [b, b])} value={branches} onChange={onBranches} label={`${branchNoun}‌ها`} />
        {branches.length > 0 && <p className="text-xs text-emerald-400 font-semibold">{fa(branches.length)} {branchNoun} انتخاب شده است.</p>}
        {branches.length === 0 && <div className="text-xs text-amber-700 bg-amber-500/10 p-3 rounded-xl" role="status">هیچ {branchNoun}‌ای انتخاب نشده است؛ این کاربر هیچ دادهٔ فروشی نمی‌بیند.</div>}
      </div>
    )
  }
  if (mode === 'office') {
    // Offices are stored as "branch|office": the same office name exists in several branches, so the pair is the key.
    const pairs = (options.offices ?? []).map((o) => o.split('|'))
    const branchNames = [...new Set(pairs.map(([b]) => b))]
    const shown = pairs.filter(([b]) => !officeBranch || b === officeBranch)
    return (
      <div className="space-y-3">
        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{scopeHints.office}</p>
        <select
          value={officeBranch}
          onChange={(e) => setOfficeBranch(e.target.value)}
          className={`rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-[var(--sr-bg-surface)] border border-white/10 text-slate-100' : 'bg-[#F5F5F7] border border-black/[0.06] text-[#1D1D1F]'
          }`}
        >
          <option value="">همهٔ شعبه‌ها</option>
          {branchNames.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        {!pairs.length && <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>فهرست دفاتر هنوز از داده خوانده نشده است.</p>}
        <Checks items={shown.map(([b, o]) => [`${b}|${o}`, o, b])} value={offices} onChange={onOffices} label="دفاتر" />
        {offices.length > 0 && <p className="text-xs text-emerald-400 font-semibold">{fa(offices.length)} دفتر انتخاب شده است.</p>}
        {offices.length === 0 && <div className="text-xs text-amber-700 bg-amber-500/10 p-3 rounded-xl" role="status">هیچ دفتری انتخاب نشده است؛ این کاربر هیچ دادهٔ فروشی نمی‌بیند.</div>}
      </div>
    )
  }
  const needle = q.trim().toLowerCase()
  const shown = people.filter((p) => (!branchFilter || p.branches.includes(branchFilter)) && (!needle || p.name.toLowerCase().includes(needle)))
  return (
    <div className="space-y-3">
      <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{scopeHints.supervisor}</p>
      <div className="flex items-center gap-2 flex-wrap">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجوی سرپرست…"
          className={`rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-white/5 border border-white/10 text-slate-100 placeholder-slate-500' : 'bg-[#F5F5F7] border border-black/[0.06] text-[#1D1D1F]'
          }`}
        />
        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className={`rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-[var(--sr-bg-surface)] border border-white/10 text-slate-100' : 'bg-[#F5F5F7] border border-black/[0.06] text-[#1D1D1F]'
          }`}
        >
          <option value="">همهٔ {branchNoun}‌ها</option>
          {(options.branches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <button
          type="button"
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
            isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
          }`}
          onClick={() => onSupervisors([...new Set([...supervisors, ...shown.map((p) => p.name)])])}
          disabled={!shown.length}
        >
          انتخاب نمایش‌داده‌شده‌ها
        </button>
        <button
          type="button"
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
            isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
          }`}
          onClick={() => onSupervisors([])}
          disabled={!supervisors.length}
        >
          پاک کردن انتخاب
        </button>
      </div>
      {!people.length && <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>فهرست سرپرست‌ها هنوز از داده خوانده نشده است.</p>}
      <Checks items={shown.map((p) => [p.name, p.name, p.branches.join('، ')])} value={supervisors} onChange={onSupervisors} label="سرپرست‌ها" />
      {supervisors.length > 0 && <p className="text-xs text-emerald-400 font-semibold">{fa(supervisors.length)} سرپرست انتخاب شده است.</p>}
      {supervisors.length === 0 && <div className="text-xs text-amber-700 bg-amber-500/10 p-3 rounded-xl" role="status">هیچ سرپرستی انتخاب نشده است؛ این کاربر هیچ دادهٔ فروشی نمی‌بیند.</div>}
    </div>
  )
}

export function RolePermissionsTree({ form, set, options, coreMode = 'kg' }) {
  const { isDark } = useAppearance()
  const adminOnlyPages = useMemo(() => new Set(options?.admin_only_pages ?? ['health']), [options?.admin_only_pages])
  const kgOnlyPages = useMemo(
    () => new Set(options?.kg_only_pages ?? ['club_b2b', 'club_visitor', 'visitor']),
    [options?.kg_only_pages],
  )
  const isChain = coreMode === 'ch'

  const visibleGroups = useMemo(() => {
    if (!isChain) return PERMISSION_GROUPS
    return PERMISSION_GROUPS
      .map((g) => ({
        ...g,
        items: g.items.filter((it) => !it.isAdminFlag && !it.requiresAdmin && !adminOnlyPages.has(it.id) && !kgOnlyPages.has(it.id)),
      }))
      .filter((g) => g.items.length > 0)
  }, [isChain, adminOnlyPages, kgOnlyPages])

  const allConfiguredPages = useMemo(() => {
    const list = []
    visibleGroups.forEach((g) => {
      g.items.forEach((it) => {
        if (!it.isAdminFlag) list.push(it.id)
      })
    })
    return list
  }, [visibleGroups])

  const otherPages = useMemo(() => {
    const existing = new Set(allConfiguredPages)
    return (options?.pages ?? [])
      .filter((p) => !existing.has(p) && (!isChain || (!adminOnlyPages.has(p) && !kgOnlyPages.has(p))))
      .map((p) => ({
        id: p,
        label: PAGE_LABEL[p] ?? p,
      }))
  }, [allConfiguredPages, options?.pages, isChain, adminOnlyPages, kgOnlyPages])

  const allAvailablePages = useMemo(
    () => [...new Set([...allConfiguredPages, ...otherPages.map((p) => p.id)])],
    [allConfiguredPages, otherPages],
  )

  const selectAllAll = () => {
    if (!isChain && form.is_admin) return
    const nonAdminPages = allAvailablePages.filter(
      (p) => !adminOnlyPages.has(p) && p !== 'health' && (!isChain || !kgOnlyPages.has(p)),
    )
    set({ pages: nonAdminPages })
  }

  const deselectAllAll = () => {
    set(isChain ? { pages: [] } : { pages: [], is_admin: false })
  }

  const totalPermissions = isChain ? allAvailablePages.length : allAvailablePages.length + 1
  const selectedCount = isChain
    ? form.pages.filter((p) => allAvailablePages.includes(p)).length
    : (form.is_admin ? allAvailablePages.length : form.pages.length) + (form.is_admin ? 1 : 0)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2 pb-1">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>
            {isChain ? 'سطوح دسترسی به منوهای فروش زنجیره‌ای' : 'سطوح دسترسی به منوها و زیرمنوها'}
          </span>
          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
            isDark ? 'text-emerald-400 bg-emerald-500/15 border border-emerald-500/25' : 'text-emerald-800 bg-emerald-50 border border-emerald-200'
          }`}>
            {fa(selectedCount)} از {fa(totalPermissions)} فعال
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="text-xs text-emerald-400 font-semibold hover:underline bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1 rounded-xl transition-colors cursor-pointer"
            onClick={selectAllAll}
          >
            انتخاب همهٔ منوها
          </button>
          <button
            type="button"
            className={`text-xs font-semibold hover:underline px-3 py-1 rounded-xl transition-colors cursor-pointer ${
              isDark ? 'text-slate-400 bg-white/5 hover:bg-white/10' : 'text-[#86868B] bg-black/[0.04] hover:bg-black/[0.08]'
            }`}
            onClick={deselectAllAll}
          >
            پاک کردن همه
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {visibleGroups.map((group) => {
          const GroupIcon = group.icon
          const groupItemCount = group.items.length
          const groupSelectedCount = group.items.filter((it) =>
            it.isAdminFlag ? Boolean(form.is_admin) : ((!isChain && Boolean(form.is_admin)) || form.pages.includes(it.id)),
          ).length

          const selectGroup = () => {
            if (!isChain && form.is_admin) return
            const pageIdsToAdd = group.items
              .filter((it) => !it.isAdminFlag && !it.requiresAdmin && !adminOnlyPages.has(it.id))
              .map((it) => it.id)
            if (!pageIdsToAdd.length) return
            set({ pages: [...new Set([...form.pages, ...pageIdsToAdd])] })
          }

          const deselectGroup = () => {
            if (!isChain && form.is_admin) return
            const pageIdsToRemove = new Set(group.items.filter((it) => !it.isAdminFlag).map((it) => it.id))
            set({ pages: form.pages.filter((p) => !pageIdsToRemove.has(p)) })
          }

          return (
            <div
              key={group.id}
              className={`border rounded-2xl p-4 shadow-xs space-y-3 flex flex-col justify-between transition-colors ${
                isDark ? 'bg-white/[0.03] border-white/10 text-[#F5F5F7]' : 'bg-white border-slate-200/80 text-[#1D1D1F]'
              }`}
            >
              <div className={`flex items-center justify-between pb-2 border-b ${isDark ? 'border-white/10' : 'border-slate-200/80'}`}>
                <div className="flex items-center gap-2.5">
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-black/[0.04] text-[#1D1D1F]'}`}>
                    <GroupIcon size={15} />
                  </span>
                  <div>
                    <h4 className={`text-xs font-bold ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>{group.title}</h4>
                    <span className={`text-xs block mt-0.5 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                      {fa(groupSelectedCount)} از {fa(groupItemCount)} انتخاب‌شده
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    className="text-xs text-emerald-400 font-semibold hover:underline px-1.5 py-0.5 cursor-pointer"
                    onClick={selectGroup}
                  >
                    انتخاب همه
                  </button>
                  <span className={`text-xs ${isDark ? 'text-white/20' : 'text-slate-300'}`}>|</span>
                  <button
                    type="button"
                    className={`text-xs font-semibold hover:underline px-1.5 py-0.5 cursor-pointer ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}
                    onClick={deselectGroup}
                  >
                    پاک کردن
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.items.map((item) => {
                  const needsAdmin = Boolean(item.requiresAdmin || adminOnlyPages.has(item.id))
                  const isChecked = item.isAdminFlag
                    ? Boolean(form.is_admin)
                    : ((!isChain && Boolean(form.is_admin)) || form.pages.includes(item.id))
                  const disabled = (!isChain && Boolean(form.is_admin)) || (needsAdmin && !form.is_admin)
                  const toggle = () => {
                    if (!disabled) {
                      set({ pages: toggleIn(form.pages, item.id) })
                    }
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={toggle}
                      disabled={disabled}
                      title={needsAdmin && !form.is_admin ? 'این صفحه فقط با فعال‌سازی دسترسی مدیریت قابل انتخاب است' : undefined}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors text-right flex items-center justify-between gap-2 select-none ${
                        disabled ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                      } ${
                        isChecked
                          ? isDark
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400 font-bold shadow-xs'
                            : 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold shadow-xs'
                          : isDark
                          ? 'bg-white/5 border-white/10 text-[#F5F5F7] hover:bg-white/10'
                          : 'bg-[#F5F5F7] border-black/[0.04] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-4 h-4 rounded-md flex items-center justify-center text-xs shrink-0 transition-colors ${
                            isChecked
                              ? 'bg-emerald-500 text-white font-bold shadow-xs'
                              : isDark
                              ? 'border border-white/20 bg-white/10'
                              : 'border border-black/[0.2] bg-white'
                          }`}
                        >
                          {isChecked && '✓'}
                        </span>
                        <span className="truncate">{item.label}</span>
                      </div>
                      {needsAdmin && (
                        <span className={`text-xs px-1.5 py-0.5 rounded-md font-semibold shrink-0 ${isDark ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-500/10 text-amber-700'}`}>
                          فقط مدیر
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}

        {otherPages.length > 0 && (
          <div className={`border rounded-2xl p-4 shadow-xs space-y-3 flex flex-col justify-between ${
            isDark ? 'bg-white/[0.03] border-white/10 text-slate-100' : 'bg-white border-slate-200/80 text-[#1D1D1F]'
          }`}>
            <div className={`flex items-center justify-between pb-2 border-b ${isDark ? 'border-white/10' : 'border-slate-200/80'}`}>
              <div className="flex items-center gap-2.5">
                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${isDark ? 'bg-white/10 text-slate-100' : 'bg-black/[0.04] text-[#1D1D1F]'}`}>
                  <Layers size={15} />
                </span>
                <div>
                  <h4 className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>سایر صفحات</h4>
                  <span className={`text-xs block mt-0.5 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                    {fa(otherPages.filter((p) => form.pages.includes(p.id)).length)} از {fa(otherPages.length)} انتخاب‌شده
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  className="text-xs text-emerald-400 font-semibold hover:underline px-1.5 py-0.5 cursor-pointer"
                  onClick={() => set({ pages: [...new Set([...form.pages, ...otherPages.map((p) => p.id)])] })}
                >
                  انتخاب همه
                </button>
                <span className={`text-xs ${isDark ? 'text-white/20' : 'text-slate-300'}`}>|</span>
                <button
                  type="button"
                  className={`text-xs font-semibold hover:underline px-1.5 py-0.5 cursor-pointer ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}
                  onClick={() => set({ pages: form.pages.filter((p) => !otherPages.some((op) => op.id === p)) })}
                >
                  پاک کردن
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {otherPages.map((item) => {
                const isChecked = form.pages.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => set({ pages: toggleIn(form.pages, item.id) })}
                    className={`px-3 py-2 rounded-xl text-xs font-medium border transition-colors text-right flex items-center justify-between gap-2 select-none cursor-pointer ${
                      isChecked
                        ? isDark
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400 font-bold shadow-xs'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold shadow-xs'
                        : isDark
                        ? 'bg-white/5 border-white/10 text-slate-100 hover:bg-white/10'
                        : 'bg-[#F5F5F7] border-black/[0.04] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-md flex items-center justify-center text-xs shrink-0 transition-colors ${
                          isChecked ? 'bg-emerald-500 text-white font-bold shadow-xs' : isDark ? 'border border-white/20 bg-white/10' : 'border border-black/[0.2] bg-white'
                        }`}
                      >
                        {isChecked && '✓'}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function CreatedCredentialsBanner({ creds, onClose }) {
  const { isDark } = useAppearance()
  if (!creds) return null
  return (
    <div className={`mb-4 p-4 rounded-2xl border flex items-center justify-between flex-wrap gap-3 text-xs ${
      isDark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
    }`}>
      <div className="space-y-1">
        <div className="font-bold">رمز عبور اولیه (تصادفی) کاربر «{creds.username}» — تغییر در ورود اول الزامی است:</div>
        <div className="flex items-center gap-2">
          <code dir="ltr" className={`px-2.5 py-1 rounded-lg border font-bold select-all ${isDark ? 'bg-black/30 border-white/10 text-emerald-300' : 'bg-white border-emerald-200 text-emerald-800'}`}>
            {creds.password}
          </code>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(creds.password)}
            className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200'}`}
          >
            کپی رمز
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="px-3 py-1 rounded-lg font-semibold bg-black/10 hover:bg-black/15 cursor-pointer"
      >
        بستن
      </button>
    </div>
  )
}
