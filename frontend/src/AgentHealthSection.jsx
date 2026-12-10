import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Star,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { get, postJson, send } from './api'
import { fa } from './format'

function parseEnvOrJson(text) {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) {
    const obj = JSON.parse(trimmed)
    return {
      apiKey: obj.api_key ?? obj.AGENT_LLM_API_KEY ?? '',
      baseUrl: obj.base_url ?? obj.AGENT_LLM_BASE_URL ?? '',
      defaultModel: obj.default_model ?? obj.model ?? obj.AGENT_LLM_MODEL ?? '',
    }
  }
  const out = {}
  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const idx = line.indexOf('=')
    const k = line.slice(0, idx).trim()
    const v = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '')
    out[k] = v
  }
  return {
    apiKey: out.AGENT_LLM_API_KEY || out.api_key || '',
    baseUrl: out.AGENT_LLM_BASE_URL || out.base_url || '',
    defaultModel: out.AGENT_LLM_MODEL || out.default_model || out.model || '',
  }
}

export function AgentHealthSection() {
  const { isDark } = useAppearance()
  const fileInputRef = useRef(null)

  const [status, setStatus] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [baseUrl, setBaseUrl] = useState('')
  const [defaultModel, setDefaultModel] = useState('')

  const [newModelId, setNewModelId] = useState('')
  const [newModelLabel, setNewModelLabel] = useState('')

  const mountedRef = useRef(true)

  const syncFormFromStatus = (data) => {
    setStatus(data)
    setBaseUrl(data?.base_url || '')
    setDefaultModel(data?.default_model || '')
    setApiKey('')
  }

  const loadConfig = async () => {
    setLoading(true)
    setError('')
    try {
      const data = await get('/admin/agent/config')
      if (mountedRef.current) syncFormFromStatus(data)
    } catch (e) {
      if (mountedRef.current) setError(e?.message || 'خطا در دریافت وضعیت سرویس ایجنت')
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }

  useEffect(() => {
    mountedRef.current = true
    loadConfig()
    return () => { mountedRef.current = false }
  }, [])

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const payload = {
        base_url: baseUrl.trim(),
        default_model: defaultModel.trim(),
      }
      if (apiKey.trim()) {
        payload.api_key = apiKey.trim()
      }
      const updated = await send('PUT', '/admin/agent/config', payload)
      syncFormFromStatus(updated)
      setNotice('تنظیمات سرویس ایجنت با موفقیت ذخیره و اعمال شد.')
    } catch (e) {
      setError(e?.message || 'خطا در ذخیره تنظیمات ایجنت')
    } finally {
      setSaving(false)
    }
  }

  const handleClearApiKey = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await send('PUT', '/admin/agent/config', { clear_api_key: true })
      syncFormFromStatus(updated)
      setNotice('کلید API ذخیره‌شده پاک شد.')
    } catch (e) {
      setError(e?.message || 'خطا در حذف کلید API')
    } finally {
      setSaving(false)
    }
  }

  const handleTestConnection = async () => {
    setTesting(true)
    setTestResult(null)
    setError('')
    try {
      const res = await postJson('/admin/agent/test', {
        model: defaultModel.trim() || undefined,
      })
      setTestResult(res)
    } catch (e) {
      setTestResult({
        ok: false,
        message: e?.message || 'خطا در بررسی اتصال سرویس ایجنت',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSetDefaultModel = async (modelId) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await send('PUT', '/admin/agent/config', { default_model: modelId })
      syncFormFromStatus(updated)
      setNotice(`مدل «${modelId}» به‌عنوان مدل پیش‌فرض ایجنت تنظیم شد.`)
    } catch (e) {
      setError(e?.message || 'خطا در تغییر مدل پیش‌فرض')
    } finally {
      setSaving(false)
    }
  }

  const handleAddModel = async (e) => {
    e.preventDefault()
    const id = newModelId.trim()
    const label = newModelLabel.trim() || id
    if (!id) {
      setError('شناسه مدل نمی‌تواند خالی باشد.')
      return
    }
    const existing = status?.models || []
    if (existing.some((m) => m.id === id)) {
      setError(`مدل «${id}» از قبل در فهرست وجود دارد.`)
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await send('PUT', '/admin/agent/config', {
        models: [...existing, { id, label }],
      })
      syncFormFromStatus(updated)
      setNewModelId('')
      setNewModelLabel('')
      setNotice(`مدل «${label}» به فهرست مدل‌های ایجنت اضافه شد.`)
    } catch (e) {
      setError(e?.message || 'خطا در افزودن مدل جدید')
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveModel = async (modelId) => {
    const existing = status?.models || []
    if (existing.length <= 1) {
      setError('حداقل یک مدل باید در فهرست ایجنت باقی بماند.')
      return
    }
    const nextModels = existing.filter((m) => m.id !== modelId)
    const nextDefault = status?.default_model === modelId ? nextModels[0].id : status?.default_model
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const updated = await send('PUT', '/admin/agent/config', {
        models: nextModels,
        default_model: nextDefault,
      })
      syncFormFromStatus(updated)
      setNotice(`مدل «${modelId}» حذف شد.`)
    } catch (e) {
      setError(e?.message || 'خطا در حذف مدل')
    } finally {
      setSaving(false)
    }
  }

  const handleFileLoad = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    try {
      const text = await file.text()
      const parsed = parseEnvOrJson(text)
      if (parsed.apiKey) setApiKey(parsed.apiKey)
      if (parsed.baseUrl) setBaseUrl(parsed.baseUrl)
      if (parsed.defaultModel) setDefaultModel(parsed.defaultModel)
      setNotice('مقادیر از فایل بارگذاری شدند؛ برای اعمال نهایی دکمه «ذخیره و اعمال تنظیمات» را بزنید.')
    } catch {
      setError('قالب فایل انتخاب‌شده معتبر نیست (فایل .env یا .json مجاز است).')
    }
  }

  const statusTone =
    status?.status === 'ready'
      ? isDark
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status?.status === 'disabled'
      ? isDark
        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
        : 'bg-rose-50 text-rose-700 border-rose-200'
      : isDark
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-amber-50 text-amber-800 border-amber-200'

  const statusLabel =
    status?.status === 'ready'
      ? 'آماده و پیکربندی‌شده'
      : status?.status === 'disabled'
      ? 'غیرفعال (ENABLE_EXPERIMENTAL_AGENT خاموش)'
      : 'نیاز به پیکربندی'

  const models = status?.models || []

  return (
    <section
      className={`relative rounded-2xl sm:rounded-3xl border p-4 sm:p-6 w-full space-y-5 ${
        isDark
          ? 'bg-[#0A0F0D] border-white/[0.08] text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
          : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      }`}
    >
      <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent via-violet-400/75 to-transparent pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-violet-600 to-indigo-500 text-white flex items-center justify-center shadow-md shadow-violet-500/20 shrink-0">
            <Bot size={20} />
          </div>
          <div>
            <h2 className={`text-sm sm:text-base font-extrabold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              وضعیت سرویس ایجنت و مدیریت مدل‌ها
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              بررسی وضعیت اتصال سرویس هوشمند، بارگذاری و ویرایش API Key / Base URL / Model و مدیریت مدل‌های مجاز
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {status && (
            <span className={`px-3 py-1 rounded-full text-xs font-bold border ${statusTone}`}>
              {statusLabel}
            </span>
          )}
          <button
            type="button"
            onClick={loadConfig}
            disabled={loading}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              isDark
                ? 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-200 border-white/10'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
            }`}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            <span>بروزرسانی</span>
          </button>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing || loading}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-l from-violet-600 to-indigo-500 hover:from-violet-500 hover:to-indigo-400 disabled:opacity-50 text-white transition-colors cursor-pointer shadow-xs"
          >
            <Wifi size={13} className={testing ? 'animate-pulse' : ''} />
            <span>{testing ? 'در حال تست اتصال...' : 'بررسی زنده اتصال ایجنت'}</span>
          </button>
        </div>
      </div>

      {/* Status Summary Cards */}
      {status && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`p-3 rounded-2xl border text-xs ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50 border-slate-200/80'}`}>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>وضعیت فعال‌سازی سرویس</div>
            <div className={`font-extrabold mt-1 ${status.enabled ? 'text-emerald-500' : 'text-rose-500'}`}>
              {status.enabled ? 'فعال (Enabled)' : 'غیرفعال (Disabled)'}
            </div>
          </div>
          <div className={`p-3 rounded-2xl border text-xs ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50 border-slate-200/80'}`}>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>وضعیت کلید API</div>
            <div className={`font-extrabold mt-1 font-mono ${status.has_api_key ? 'text-emerald-500' : 'text-amber-500'}`} dir="ltr">
              {status.has_api_key ? status.api_key_masked : 'تنظیم نشده'}
            </div>
          </div>
          <div className={`p-3 rounded-2xl border text-xs ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50 border-slate-200/80'}`}>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>مدل پیش‌فرض فعال</div>
            <div className={`font-extrabold mt-1 font-mono truncate ${isDark ? 'text-violet-300' : 'text-violet-700'}`} dir="ltr">
              {status.default_model || '—'}
            </div>
          </div>
          <div className={`p-3 rounded-2xl border text-xs ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50 border-slate-200/80'}`}>
            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد مدل‌های ثبت‌شده</div>
            <div className={`font-extrabold mt-1 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {fa(models.length)} مدل
            </div>
          </div>
        </div>
      )}

      {/* Feedback & Live Test Banners */}
      {error && (
        <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${isDark ? 'bg-rose-500/10 border-rose-500/25 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
          <AlertTriangle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${isDark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {testResult && (
        <div
          className={`p-3 rounded-xl border text-xs space-y-1 ${
            testResult.ok
              ? isDark
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : isDark
              ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap font-bold">
            <span className="flex items-center gap-1.5">
              {testResult.ok ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              {testResult.message}
            </span>
            {testResult.latency_ms != null && (
              <span className="tabular-nums opacity-85">
                مدل: <span className="font-mono">{testResult.model || '—'}</span> · زمان پاسخ: {fa(testResult.latency_ms)} میلی‌ثانیه
              </span>
            )}
          </div>
          {testResult.detail && (
            <div className="font-mono text-xs opacity-80 break-all" dir="ltr">
              {testResult.detail}
            </div>
          )}
        </div>
      )}

      {/* Two-Column Body: Connection Config + Models Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Connection Settings Form */}
        <form
          onSubmit={handleSaveSettings}
          className={`p-4 rounded-2xl border space-y-3.5 ${isDark ? 'bg-white/[0.02] border-white/[0.07]' : 'bg-slate-50/70 border-slate-200/80'}`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className={`text-xs font-extrabold flex items-center gap-1.5 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
              <KeyRound size={14} className="text-violet-400" />
              <span>تنظیمات اتصال (API Key / Base URL / Model)</span>
            </div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".env,.txt,.json"
                className="hidden"
                onChange={handleFileLoad}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/10'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <Upload size={12} />
                <span>بارگذاری از فایل (.env / .json)</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <label className="block space-y-1">
              <div className="flex items-center justify-between">
                <span className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>API Key</span>
                {status?.has_api_key && (
                  <button
                    type="button"
                    onClick={handleClearApiKey}
                    disabled={saving}
                    className="text-xs font-bold text-rose-400 hover:text-rose-300 cursor-pointer"
                  >
                    حذف کلید ذخیره‌شده
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type={showKey ? 'text' : 'password'}
                  dir="ltr"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={status?.has_api_key ? `فعلی: ${status.api_key_masked} (برای تغییر وارد کنید)` : 'sk-...'}
                  className={`w-full px-3 py-2 pl-9 rounded-xl border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 ${
                    isDark
                      ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100 placeholder-slate-500'
                      : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'مخفی کردن کلید' : 'نمایش کلید'}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </label>

            <label className="block space-y-1">
              <span className={`text-xs font-bold block ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>Base URL</span>
              <input
                type="text"
                dir="ltr"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://api.example.com/v1"
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100 placeholder-slate-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
            </label>

            <label className="block space-y-1">
              <span className={`text-xs font-bold block ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>مدل پیش‌فرض (Model)</span>
              <input
                type="text"
                dir="ltr"
                value={defaultModel}
                onChange={(e) => setDefaultModel(e.target.value)}
                placeholder="deepseek-v4-pro"
                className={`w-full px-3 py-2 rounded-xl border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100 placeholder-slate-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
            </label>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-l from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 disabled:opacity-50 text-white transition-colors cursor-pointer shadow-xs"
            >
              <Save size={14} />
              <span>{saving ? 'در حال ذخیره...' : 'ذخیره و اعمال تنظیمات'}</span>
            </button>
          </div>
        </form>

        {/* Models Management */}
        <div className={`p-4 rounded-2xl border space-y-3.5 ${isDark ? 'bg-white/[0.02] border-white/[0.07]' : 'bg-slate-50/70 border-slate-200/80'}`}>
          <div className={`text-xs font-extrabold flex items-center gap-1.5 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
            <Star size={14} className="text-amber-400" />
            <span>مدیریت مدل‌های ایجنت (افزودن، حذف و پیش‌فرض)</span>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {models.map((m) => {
              const isDefault = m.id === status?.default_model
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                    isDefault
                      ? isDark
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-emerald-50/80 border-emerald-200'
                      : isDark
                      ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <div className={`font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{m.label}</div>
                    <div className={`font-mono text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`} dir="ltr">
                      {m.id}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isDefault ? (
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-100 text-emerald-800'}`}>
                        پیش‌فرض
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultModel(m.id)}
                        disabled={saving}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          isDark
                            ? 'bg-white/[0.04] hover:bg-amber-500/15 hover:text-amber-300 border-white/10 text-slate-300'
                            : 'bg-slate-100 hover:bg-amber-50 hover:text-amber-800 border-slate-200 text-slate-700'
                        }`}
                      >
                        پیش‌فرض کن
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveModel(m.id)}
                      disabled={saving || models.length <= 1}
                      aria-label={`حذف مدل ${m.id}`}
                      title={models.length <= 1 ? 'حداقل یک مدل باید باقی بماند' : 'حذف مدل'}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <form onSubmit={handleAddModel} className="pt-2 border-t border-white/[0.06] space-y-2">
            <div className={`text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>افزودن مدل جدید</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                dir="ltr"
                value={newModelId}
                onChange={(e) => setNewModelId(e.target.value)}
                placeholder="Model ID (e.g. gpt-4o-mini)"
                className={`px-3 py-2 rounded-xl border text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100 placeholder-slate-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
              <input
                type="text"
                value={newModelLabel}
                onChange={(e) => setNewModelLabel(e.target.value)}
                placeholder="نام نمایشی (اختیاری)"
                className={`px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-violet-500/30 ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100 placeholder-slate-500'
                    : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
                }`}
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || !newModelId.trim()}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white transition-colors cursor-pointer"
              >
                <Plus size={14} />
                <span>افزودن مدل</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  )
}
