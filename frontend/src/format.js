const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']

const nf = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })

const nf2 = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 })

/** @param {number | null | undefined} n @returns {string} */
export const fa = (n) => nf.format(Math.round(n ?? 0))
/** @param {number | null | undefined} n @returns {string} */
export const fa1 = (n) => (n == null ? '—' : nf1.format(n))
/** @param {number | null | undefined} n @returns {string} */
export const fa2 = (n) => (n == null ? '—' : nf2.format(n))

// 1 میلیارد ریال = 1e9 ریال
/** @param {number | null | undefined} rial @returns {string} */
export const billions = (rial) => nf.format(Math.round((rial ?? 0) / 1e9))
/** @param {number | null | undefined} rial @returns {string} */
export const billions1 = (rial) => nf1.format((rial ?? 0) / 1e9)

/** @param {string | number | null | undefined} s @returns {string} */
export const faDigits = (s) => String(s ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])

/** @param {string} ym @returns {string} */
export const monthName =(ym) => MONTHS[Number(ym.slice(4)) - 1]
/** @param {string} ym @returns {string} */
export const monthLabel = (ym) => `${monthName(ym)} ${nf.format(Number(ym.slice(0, 4))).replace(/٬/g, '')}`

export const dayLabel = (jdate) => {
  const [, m, d] = jdate.split('/')
  return `${nf.format(Number(d))} ${MONTHS[Number(m) - 1]}`
}

export const monthRange = (ym) => ({
  start: `${ym.slice(0, 4)}/${ym.slice(4)}/01`,
  end: `${ym.slice(0, 4)}/${ym.slice(4)}/31`,
})
