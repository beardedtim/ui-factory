import { existsSync, readFileSync } from 'node:fs'
import { parse } from 'yaml'

// The Dev switches: each makes the app fail or slow down on purpose, so that state can be tried by hand.
export type DevSwitches = {
  'search.fails': boolean
  'search.slow': boolean
  'assistant.fails': boolean
  'assistant.slow': boolean
  'assistant.drops': boolean
}

// Every Dev switch off: the app as it really is.
export const allOff: DevSwitches = {
  'search.fails': false,
  'search.slow': false,
  'assistant.fails': false,
  'assistant.slow': false,
  'assistant.drops': false,
}

// The Dev switches as this run's switches file sets them now: the file DEV_SWITCHES_FILE names, or by default
// `config/dev.yaml`, from the repo root (the working directory). It is read on each call, so a saved change applies to
// the next request without a restart. A missing file, or a switch it leaves out, is off.
export function devSwitches(file = process.env.DEV_SWITCHES_FILE || 'config/dev.yaml'): DevSwitches {
  const set: Record<string, unknown> = (existsSync(file) && parseYaml(file)) || {}
  return Object.fromEntries(Object.keys(allOff).map((name) => [name, set[name] === true])) as DevSwitches
}

// The YAML in this file, or an error naming the file if it is not valid YAML.
function parseYaml(file: string): Record<string, unknown> | null {
  try {
    return parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${file} is not valid YAML: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    })
  }
}
