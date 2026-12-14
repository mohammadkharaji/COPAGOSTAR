import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle, BookOpen, Check, Clock, Edit2, Layers, Pin, Plus, Search, Tag, Trash2, X,
} from 'lucide-react'
import { send, useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa } from './format'

function renderInline(text, isDark) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g)
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          dir="ltr"
          className={`inline-block px-1.5 py-0.5 mx-0.5 rounded-md text-[12px] font-mono ${
            isDark
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/20'
              : 'bg-slate-100 text-emerald-800 border border-slate-200'
          }`}
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className={isDark ? 'font-bold text-white' : 'font-bold text-slate-900'}>
          {part.slice(2, -2)}
        </strong>
      )
    }
    return <span key={idx}>{part}</span>
  })
}

function ArticleContent({ content, isDark }) {
  const lines = (content || '').split('\n')
  const blocks = []
  let listItems = []

  const flushList = (keyPrefix) => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`${keyPrefix}-ul`} className="space-y-2 my-3 pr-5 list-disc marker:text-emerald-400">
          {listItems.map((item, i) => (
            <li key={i} className={`text-sm leading-7 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              {renderInline(item, isDark)}
            </li>
          ))}
        </ul>
      )
      listItems = []
    }
  }

  lines.forEach((raw, idx) => {
    const line = raw.trim()
    if (!line) {
      flushList(`b-${idx}`)
      return
    }
    if (line.startsWith('## ')) {
      flushList(`b-${idx}`)
      blocks.push(
        <h2
          key={`h2-${idx}`}
          className={`text-base font-bold mt-6 mb-2.5 pb-1.5 border-b ${
            isDark ? 'text-emerald-300 border-emerald-500/15' : 'text-emerald-800 border-slate-200'
          }`}
        >
          {line.slice(3)}
        </h2>
      )
      return
    }
    if (line.startsWith('### ')) {
      flushList(`b-${idx}`)
      blocks.push(
        <h3 key={`h3-${idx}`} className={`text-sm font-bold mt-4 mb-1.5 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
          {line.slice(4)}
        </h3>
      )
      return
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listItems.push(line.slice(2))
      return
    }
    flushList(`b-${idx}`)
    blocks.push(
      <p key={`p-${idx}`} className={`text-sm leading-7 my-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
        {renderInline(line, isDark)}
      </p>
    )
  })
  flushList('end')

  return <div className="space-y-1">{blocks}</div>
}

const EMPTY_FORM = {
  title: '',
  category: 'overview',
  summary: '',
  content: '',
  tagsText: '',
  is_pinned: false,
  sort_order: 100,
}

export default function KnowledgeBasePage({ isAdmin = false, initialSlug = '' }) {
  const { isDark } = useAppearance()
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (initialSlug) {
      setCategory('all')
      setQuery('')
      setDebouncedQuery('')
    }
  }, [initialSlug])

  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 200)
    return () => clearTimeout(t)
  }, [query])

  const kb = useApi('/knowledge-base', {
    ...(category !== 'all' ? { category } : {}),
    ...(debouncedQuery ? { q: debouncedQuery } : {}),
    v: refreshTick,
  })

  const articles = useMemo(() => kb.data?.articles ?? [], [kb.data])
  const categories = useMemo(() => kb.data?.categories ?? [], [kb.data])
  const canEdit = Boolean(isAdmin || kb.data?.is_admin)

  const categoryLabel = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.label])),
    [categories]
  )

  useEffect(() => {
    if (!articles.length) {
      setSelectedId(null)
      return
    }
    if (initialSlug) {
      const slugHit = articles.find((a) => a.slug === initialSlug)
      if (slugHit) {
        setSelectedId(slugHit.id)
        return
      }
    }
    if (!selectedId || !articles.some((a) => a.id === selectedId)) {
      setSelectedId(articles[0].id)
    }
  }, [articles, selectedId, initialSlug])

  const activeArticle = useMemo(
    () => articles.find((a) => a.id === selectedId) || null,
    [articles, selectedId]
  )

  const cardCls = isDark
    ? 'bg-[var(--sr-bg-surface)] border border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.36)] text-[#F5F5F7]'
    : 'bg-white border border-black/[0.05] shadow-[0_8px_30px_rgb(0,0,0,0.04)] text-[#1D1D1F]'

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, category: category !== 'all' ? category : 'overview' })
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (article) => {
    setEditingId(article.id)
    setForm({
      title: article.title,
      category: article.category,
      summary: article.summary || '',
      content: article.content,
      tagsText: (article.tags || []).join('، '),
      is_pinned: Boolean(article.is_pinned),
      sort_order: article.sort_order ?? 100,
    })
    setFormError('')
    setModalOpen(true)
  }

  const saveArticle = async (e) => {
    e.preventDefault()
    setFormError('')
    const tags = form.tagsText
      .split(/[,،]+/)
      .map((t) => t.trim())
      .filter(Boolean)
    const payload = {
      title: form.title.trim(),
      category: form.category,
      summary: form.summary.trim(),
      content: form.content.trim(),
      tags,
      is_pinned: Boolean(form.is_pinned),
      sort_order: Number(form.sort_order) || 100,
    }
    if (payload.title.length < 3) {
      setFormError('عنوان مقاله باید حداقل ۳ کاراکتر باشد.')
      return
    }
    if (payload.content.length < 10) {
      setFormError('متن مقاله باید حداقل ۱۰ کاراکتر باشد.')
      return
    }
    setSaving(true)
    try {
      const res = editingId
        ? await send('PUT', `/knowledge-base/${editingId}`, payload)
        : await send('POST', '/knowledge-base', payload)
      setModalOpen(false)
      if (res?.article?.id) setSelectedId(res.article.id)
      setRefreshTick((t) => t + 1)
    } catch (ex) {
      setFormError(ex?.message || 'ذخیره مقاله ناموفق بود.')
    } finally {
      setSaving(false)
    }
  }

  const deleteArticle = async (id) => {
    try {
      await send('DELETE', `/knowledge-base/${id}`)
      setConfirmDeleteId(null)
      setRefreshTick((t) => t + 1)
    } catch (ex) {
      setFormError(ex?.message || 'حذف مقاله ناموفق بود.')
    }
  }

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5" dir="rtl">
      {/* Header & Search */}
      <div data-tour="kb-header" className={`${cardCls} rounded-2xl p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-cyan-500 to-emerald-500 text-white flex items-center justify-center shadow-sm shadow-cyan-500/25">
              <BookOpen size={22} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold">پایگاه دانش سامانه نبض فروش</h1>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  isDark ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/25' : 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                }`}>
                  {fa(articles.length)} مقاله
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                مرجع مستندات کسب‌وکار، فرمول‌های محاسباتی، راهنمای صفحات و قوانین دسترسی پروژه کوپا گستر
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search size={15} className={`absolute right-3 top-1/2 -translate-y-1/2 ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو در مقالات و برچسب‌ها..."
                className={`w-full pr-9 pl-8 py-2 rounded-xl text-xs border sr-focus-ring transition-colors ${
                  isDark
                    ? 'bg-black/30 border-white/10 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-cyan-500'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  aria-label="پاک کردن جستجو"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white shadow-sm cursor-pointer transition-colors"
              >
                <Plus size={15} />
                مقاله جدید
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div data-tour="kb-categories" className="flex items-center gap-2 flex-wrap pt-1">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
              category === 'all'
                ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                : isDark
                ? 'bg-white/[0.03] border-white/[0.06] text-slate-300 hover:bg-white/[0.07]'
                : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            همه دسته‌ها
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                category === cat.id
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                  : isDark
                  ? 'bg-white/[0.03] border-white/[0.06] text-slate-300 hover:bg-white/[0.07]'
                  : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {kb.error && (
        <div className="exec-alert err" role="alert">
          بارگذاری پایگاه دانش ناموفق بود.
        </div>
      )}

      {/* Main Master-Detail Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Article List */}
        <div className={`${cardCls} rounded-2xl p-3 lg:col-span-4 space-y-2 max-h-[72vh] overflow-y-auto`}>
          {kb.loading && !articles.length ? (
            <div className="p-6 text-center text-xs text-slate-400">در حال بارگذاری مقالات…</div>
          ) : !articles.length ? (
            <div className="p-6 text-center text-xs text-slate-400">مقاله‌ای با این فیلتر یافت نشد.</div>
          ) : (
            articles.map((item) => {
              const active = item.id === activeArticle?.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setSelectedId(item.id); setConfirmDeleteId(null) }}
                  className={`w-full text-right p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                    active
                      ? isDark
                        ? 'bg-cyan-500/12 border-cyan-500/35 shadow-[0_0_20px_rgba(6,182,212,0.1)]'
                        : 'bg-cyan-50 border-cyan-300'
                      : isDark
                      ? 'bg-white/[0.02] border-white/[0.04] hover:bg-white/[0.05]'
                      : 'bg-slate-50/70 border-slate-200/70 hover:bg-slate-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`text-xs font-bold leading-5 ${
                      active ? (isDark ? 'text-cyan-300' : 'text-cyan-900') : (isDark ? 'text-slate-100' : 'text-slate-900')
                    }`}>
                      {item.title}
                    </span>
                    {item.is_pinned && (
                      <Pin size={13} className="text-amber-400 shrink-0 mt-0.5" title="پین‌شده" />
                    )}
                  </div>
                  {item.summary && (
                    <p className={`text-xs leading-5 line-clamp-2 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {item.summary}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className={`text-xs px-2 py-0.5 rounded-md ${
                      isDark ? 'bg-white/[0.05] text-slate-300' : 'bg-white text-slate-600 border border-slate-200'
                    }`}>
                      {categoryLabel[item.category] || item.category}
                    </span>
                  </div>
                </button>
              )
            })
          )}
        </div>

        {/* Article Reader */}
        <div data-tour="kb-reader" className={`${cardCls} rounded-2xl p-6 lg:col-span-8 min-h-[460px]`}>
          {!activeArticle ? (
            <div className="flex flex-col items-center justify-center h-80 text-center space-y-2">
              <BookOpen size={36} className="text-slate-500" />
              <p className="text-sm font-semibold text-slate-400">یک مقاله را از فهرست انتخاب کنید</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className={`pb-4 border-b flex flex-wrap items-start justify-between gap-3 ${
                isDark ? 'border-white/[0.06]' : 'border-slate-200'
              }`}>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-semibold ${
                      isDark ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/25' : 'bg-cyan-50 text-cyan-800 border border-cyan-200'
                    }`}>
                      <Layers size={12} />
                      {categoryLabel[activeArticle.category] || activeArticle.category}
                    </span>
                    {activeArticle.is_pinned && (
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold ${
                        isDark ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25' : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}>
                        <Pin size={11} />
                        مهم
                      </span>
                    )}
                    <span className={`inline-flex items-center gap-1 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      <Clock size={12} />
                      به‌روزرسانی: {activeArticle.updated_at ? (() => {
                        const d = new Date(activeArticle.updated_at)
                        return Number.isNaN(d.getTime()) ? activeArticle.updated_at.slice(0, 10) : new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
                      })() : '—'}
                    </span>
                  </div>
                  <h1 className="text-xl font-bold leading-8">{activeArticle.title}</h1>
                  {activeArticle.summary && (
                    <p className={`text-xs leading-6 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {activeArticle.summary}
                    </p>
                  )}
                </div>

                {canEdit && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(activeArticle)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                        isDark
                          ? 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/[0.08]'
                          : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <Edit2 size={13} />
                      ویرایش
                    </button>

                    {confirmDeleteId === activeArticle.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => deleteArticle(activeArticle.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
                        >
                          <Check size={13} />
                          تایید حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs cursor-pointer ${
                            isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          انصراف
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeArticle.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-rose-500/25 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 cursor-pointer transition-colors"
                      >
                        <Trash2 size={13} />
                        حذف
                      </button>
                    )}
                  </div>
                )}
              </div>

              <ArticleContent content={activeArticle.content} isDark={isDark} />

              {activeArticle.tags?.length > 0 && (
                <div className={`pt-4 border-t flex items-center gap-2 flex-wrap ${
                  isDark ? 'border-white/[0.06]' : 'border-slate-200'
                }`}>
                  <Tag size={13} className="text-slate-400" />
                  {activeArticle.tags.map((t, i) => (
                    <span
                      key={i}
                      className={`px-2.5 py-0.5 rounded-lg text-xs ${
                        isDark ? 'bg-white/[0.04] text-slate-300 border border-white/[0.06]' : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className={`${cardCls} w-full max-w-2xl rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto`}>
            <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
              <h2 className="text-base font-bold">
                {editingId ? 'ویرایش مقاله پایگاه دانش' : 'ایجاد مقاله جدید در پایگاه دانش'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className={`p-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg cursor-pointer ${isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'}`}
                aria-label="بستن"
              >
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div className={`flex items-center gap-2 p-3 rounded-xl border text-xs ${
                isDark ? 'bg-rose-500/15 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                <AlertCircle size={15} />
                {formError}
              </div>
            )}

            <form onSubmit={saveArticle} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1 block">
                  <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>عنوان مقاله *</span>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className={`w-full px-3 py-2 rounded-xl text-xs border sr-focus-ring ${
                      isDark ? 'bg-black/35 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                </label>

                <label className="space-y-1 block">
                  <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>دسته‌بندی *</span>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className={`w-full px-3 py-2 rounded-xl text-xs border sr-focus-ring ${
                      isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="space-y-1 block">
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>خلاصه کوتاه</span>
                <input
                  type="text"
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-xl text-xs border sr-focus-ring ${
                    isDark ? 'bg-black/35 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </label>

              <label className="space-y-1 block">
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                  متن مقاله * <span className={`text-xs font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>(پشتیبانی از ## تیتر، - لیست، **بولد** و `کد`)</span>
                </span>
                <textarea
                  rows={10}
                  required
                  value={form.content}
                  onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                  className={`w-full px-3 py-2 rounded-xl text-xs border sr-focus-ring leading-6 ${
                    isDark ? 'bg-black/35 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <label className="space-y-1 block sm:col-span-2">
                  <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>برچسب‌ها (جداشده با ویرگول)</span>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                    placeholder="مثال: تارگت، فرمول، تعداد کالا"
                    className={`w-full px-3 py-2 rounded-xl text-xs border sr-focus-ring ${
                      isDark ? 'bg-black/35 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  />
                </label>

                <label className="flex items-center gap-2 py-2 cursor-pointer min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={form.is_pinned}
                    onChange={(e) => setForm((f) => ({ ...f, is_pinned: e.target.checked }))}
                    className="rounded accent-emerald-600"
                  />
                  <span className="text-xs font-semibold">پین در بالای فهرست</span>
                </label>
              </div>

              <div className={`flex items-center justify-end gap-2 pt-3 border-t ${isDark ? 'border-white/[0.08]' : 'border-slate-200'}`}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    isDark ? 'bg-white/10 text-slate-300 hover:bg-white/15' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'در حال ذخیره...' : editingId ? 'ذخیره تغییرات' : 'انتشار مقاله'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
