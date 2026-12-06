// The look-and-feel limit (ADR 0010): fails when a change touched a file outside the look. `task look` runs it, and
// the look-and-feel skill tells the agent to; `task check` never does, so engineering is not limited.
//   task look                        what this checkout touched since it left main
//   LOOK_BASE=origin/main task look  since it left another branch
import { spawnSync } from 'node:child_process'
import { matchesGlob } from 'node:path'

// What /look-and-feel may change: views, pages and their stories in any feature, handoff tickets, and recorded
// verification. The skill names these same patterns, and a test holds the two together. No `*` matches a name that
// starts with a dot, so what is under `.archive/` stays history.
export const theLook = [
  'src/**/*.view.tsx',
  'src/**/*.page.tsx',
  'src/**/*.view.stories.tsx',
  'src/**/*.page.stories.tsx',
  '.tickets/*/*.md',
  '.verification/**',
]

export const inTheLook = (path: string) => theLook.some((pattern) => matchesGlob(path, pattern))

// Every file this checkout touched since it left the base: committed, staged, edited or not yet known to git. A
// deleted file counts, and a renamed one counts by both its names.
function touchedSince(base: string): string[] {
  const git = (...args: string[]) => {
    const run = spawnSync('git', args, { encoding: 'utf8' })
    if (run.status !== 0) throw new Error(run.stderr.trim())
    return run.stdout
  }
  const start = git('merge-base', base, 'HEAD').trim()
  const names = ['diff', '--name-only', '--no-renames', '-z']
  const lists = [
    git(...names, start, 'HEAD'),
    git(...names, '--cached', start),
    git(...names, start),
    git('ls-files', '--others', '--exclude-standard', '-z'),
  ]
  return [...new Set(lists.flatMap((list) => list.split('\0')).filter(Boolean))].sort()
}

if (import.meta.main) {
  const base = process.env.LOOK_BASE || 'main'
  let touched: string[]
  try {
    touched = touchedSince(base)
  } catch (error) {
    console.error(`Could not tell what this change touched since ${base}:\n${(error as Error).message}`)
    process.exit(2)
  }
  const outside = touched.filter((path) => !inTheLook(path))
  if (outside.length > 0) {
    console.error(
      [
        `This change touched ${outside.length} file(s) outside the look since ${base}:`,
        ...outside.map((path) => `  ${path}`),
        'This is a handoff. /look-and-feel may change only views, pages and their stories, and add handoff tickets and',
        `recorded verification (${theLook.join(', ')}).`,
        'Put these files back as they are on the base, and write a handoff ticket saying what engineering must change.',
      ].join('\n'),
    )
    process.exit(1)
  }
  console.log(`The change stayed within the look: ${touched.length} file(s) touched since ${base}, none outside it.`)
}
