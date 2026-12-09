import { DEFAULT_KPIS, validateConfig, weightSum, parseLadder, formatLadder } from './ladder'

describe('ladder config helpers', () => {
  it('rejects negative scores and invalid basket thresholds', () => {
    expect(validateConfig({ kpis: [{ ...DEFAULT_KPIS[1], weight: 1, threshold: 0 }] }).length).toBeGreaterThan(0)
    expect(validateConfig({ kpis: [{ ...DEFAULT_KPIS[0], weight: 1, ladder: [[.6, -2]] }] }).length).toBeGreaterThan(0)
  })
  it('default kpis sum to one and validate', () => {
    expect(weightSum(DEFAULT_KPIS)).toBeCloseTo(1, 3)
    expect(validateConfig({ kpis: DEFAULT_KPIS, grade_bands: [], prize_table: [] })).toEqual([])
  })

  it('rejects weights that do not sum to one', () => {
    const kpis = [{ ...DEFAULT_KPIS[0], weight: 0.5 }]
    expect(validateConfig({ kpis, grade_bands: [], prize_table: [] })[0]).toContain('ضرایب')
  })

  it('rejects overlapping prize ranges and non-increasing ladders', () => {
    const errs = validateConfig({
      // weight 1 and equal scores isolate the two faults under test: thresholds going down, and the prize overlap
      kpis: [{ ...DEFAULT_KPIS[0], weight: 1, ladder: [[0.9, 25], [0.6, 25]] }],
      grade_bands: [],
      prize_table: [{ rank_from: 1, rank_to: 3, amount: 1 }, { rank_from: 3, rank_to: 5, amount: 1 }],
    })
    expect(errs.length).toBe(2)
  })

  it('parses and formats ladder text', () => {
    expect(parseLadder('0.6:8.75, 0.7:11.38')).toEqual([[0.6, 8.75], [0.7, 11.38]])
    expect(formatLadder([[0.6, 8.75]])).toBe('0.6:8.75')
  })

  it('validates grade bands order (A must be strictly greater than B)', () => {
    const valid = validateConfig({
      kpis: DEFAULT_KPIS,
      grade_bands: [{ grade: 'C', min_rial: 0 }, { grade: 'B', min_rial: 50 }, { grade: 'A', min_rial: 100 }],
      prize_table: []
    })
    expect(valid).toEqual([])

    const invalid = validateConfig({
      kpis: DEFAULT_KPIS,
      grade_bands: [{ grade: 'C', min_rial: 0 }, { grade: 'B', min_rial: 100 }, { grade: 'A', min_rial: 50 }],
      prize_table: []
    })
    expect(invalid.some((e) => e.includes('درجه A'))).toBe(true)
  })

  it('validates coverage_count and target_categories scopes', () => {
    expect(validateConfig({
      kpis: [
        { key: 'cov', label: 'اشتراک اوکوپا', metric: 'coverage_count', weight: 0.6, ladder: [[45, 10], [55, 17.5], [70, 25]], target_categories: ['اوکوپا'] },
        { key: 'rial', label: 'ریال اوکوپا', metric: 'rial', weight: 0.4, ladder: [[0.8, 12.5], [0.9, 18.75], [1, 25]], target_categories: ['اوکوپا'] },
      ],
      grade_bands: [],
      prize_table: [],
    })).toEqual([])
    expect(validateConfig({
      kpis: [{ key: 'cov', label: 'اشتراک', metric: 'coverage_count', weight: 1, ladder: [[45, 10]], target_categories: [''] }],
      grade_bands: [],
      prize_table: [],
    }).length).toBeGreaterThan(0)
  })
})
