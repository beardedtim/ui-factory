import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter'
import { basename } from 'node:path'

// Where an end-to-end run's time went (fast-e2e ticket 01), in milliseconds: the whole run, the time before its first
// spec started (building and starting the servers), and each test that ran.
export type Run = { total: number; beforeFirstSpec: number; tests: { file: string; title: string; duration: number }[] }

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const width = (texts: string[]) => Math.max(...texts.map((text) => text.length))

// Rows of a label and a time, the labels lined up on the left and the times on the right.
const timeTable = (indent: string, rows: [string, number][]) => {
  const labelWidth = width(rows.map(([label]) => label))
  const timeWidth = width(rows.map(([, ms]) => seconds(ms)))
  return rows.map(([label, ms]) => `${indent}${label.padEnd(labelWidth)}  ${seconds(ms).padStart(timeWidth)}`)
}

// The run's statistics, pretty-printed: its total time and time before the first spec, each spec file's time slowest
// first, and its 10 slowest tests.
export function statistics({ total, beforeFirstSpec, tests }: Run): string {
  const fileTimes = new Map<string, number>()
  for (const { file, duration } of tests) fileTimes.set(file, (fileTimes.get(file) ?? 0) + duration)
  const slowestFiles = [...fileTimes].sort(([, a], [, b]) => b - a)
  const slowestTests = [...tests].sort((a, b) => b.duration - a.duration).slice(0, 10)
  const timeWidth = width(slowestTests.map(({ duration }) => seconds(duration)))
  const fileWidth = width(slowestTests.map(({ file }) => file))

  return [
    'Suite statistics',
    ...timeTable('  ', [
      ['Total', total],
      ['Before the first spec', beforeFirstSpec],
    ]),
    '',
    '  Spec files, slowest first',
    ...timeTable('    ', slowestFiles),
    '',
    '  Slowest tests',
    ...slowestTests.map(
      ({ file, title, duration }) =>
        `    ${seconds(duration).padStart(timeWidth)}  ${file.padEnd(fileWidth)}  ${title}`,
    ),
  ].join('\n')
}

// A Playwright reporter that prints the run's statistics at its end, after the list reporter's failures.
export default class StatisticsReporter implements Reporter {
  private firstSpecStart?: number
  private tests: Run['tests'] = []

  onTestBegin(_test: TestCase, { startTime }: TestResult) {
    this.firstSpecStart ??= startTime.getTime()
  }

  onTestEnd(test: TestCase, { duration }: TestResult) {
    this.tests.push({ file: basename(test.location.file), title: test.title, duration })
  }

  onEnd({ startTime, duration }: FullResult) {
    // A run that never started a spec spent all its time before one.
    const beforeFirstSpec = this.firstSpecStart === undefined ? duration : this.firstSpecStart - startTime.getTime()
    console.log(`\n${statistics({ total: duration, beforeFirstSpec, tests: this.tests })}\n`)
  }
}
