import type { FullResult, TestCase, TestResult } from '@playwright/test/reporter'
import { describe, expect, it, vi } from 'vitest'
import StatisticsReporter, { statistics } from './e2e/statistics'

const test = (file: string, title: string, seconds: number) => ({ file, title, duration: seconds * 1000 })

// fast-e2e ticket 01: every end-to-end run ends with where its time went.
describe("the end-to-end suite's statistics", () => {
  it("show the run's total time, the time before the first spec, each spec file's time slowest first, and its slowest tests", () => {
    const run = {
      total: 75_400,
      beforeFirstSpec: 12_300,
      tests: [
        test('search.spec.ts', 'finds a page', 2),
        test('assistant.spec.ts', 'answers a question', 20.5),
        test('search.spec.ts', 'shows no results', 1.25),
        test('assistant.spec.ts', 'streams its reply', 4),
      ],
    }

    expect(statistics(run)).toBe(
      [
        'Suite statistics',
        '  Total                  75.4s',
        '  Before the first spec  12.3s',
        '',
        '  Spec files, slowest first',
        '    assistant.spec.ts  24.5s',
        '    search.spec.ts      3.3s',
        '',
        '  Slowest tests',
        '    20.5s  assistant.spec.ts  answers a question',
        '     4.0s  assistant.spec.ts  streams its reply',
        '     2.0s  search.spec.ts     finds a page',
        '     1.3s  search.spec.ts     shows no results',
      ].join('\n'),
    )
  })

  it('list only the 10 slowest tests', () => {
    const tests = Array.from({ length: 12 }, (_, i) => test('search.spec.ts', `test ${i + 1}`, i + 1))

    const lines = statistics({ total: 80_000, beforeFirstSpec: 2_000, tests }).split('\n')

    expect(lines.slice(lines.indexOf('  Slowest tests') + 1)).toEqual([
      '    12.0s  search.spec.ts  test 12',
      '    11.0s  search.spec.ts  test 11',
      '    10.0s  search.spec.ts  test 10',
      '     9.0s  search.spec.ts  test 9',
      '     8.0s  search.spec.ts  test 8',
      '     7.0s  search.spec.ts  test 7',
      '     6.0s  search.spec.ts  test 6',
      '     5.0s  search.spec.ts  test 5',
      '     4.0s  search.spec.ts  test 4',
      '     3.0s  search.spec.ts  test 3',
    ])
  })

  it('end a failing run too, timing the wait before its first spec from the run\'s start to its first test\'s start', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const reporter = new StatisticsReporter()
    const notFound = { title: 'shows Page not found', location: { file: '/repo/e2e/not-found.spec.ts' } } as TestCase
    const runStart = new Date('2026-12-05T10:00:00Z')

    reporter.onTestBegin(notFound, { startTime: new Date('2026-12-05T10:00:09.5Z') } as TestResult)
    reporter.onTestEnd(notFound, { status: 'failed', duration: 1_500 } as TestResult)
    reporter.onEnd({ status: 'failed', startTime: runStart, duration: 11_000 } as FullResult)

    expect(log).toHaveBeenCalledWith(
      [
        '',
        'Suite statistics',
        '  Total                  11.0s',
        '  Before the first spec   9.5s',
        '',
        '  Spec files, slowest first',
        '    not-found.spec.ts  1.5s',
        '',
        '  Slowest tests',
        '    1.5s  not-found.spec.ts  shows Page not found',
        '',
      ].join('\n'),
    )
    log.mockRestore()
  })
})
