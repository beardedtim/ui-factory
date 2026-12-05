import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'

// The suite's own switches file, which every dev server of the suite reads on each request (DEV_SWITCHES_FILE). It is
// gitignored; the suite never writes config/dev.yaml.
export const devSwitchesFile = join(import.meta.dirname, '.dev-switches.yaml')

// The Dev switches, as config/dev.yaml documents them. The suite imports nothing from the app, so it keeps its own list.
const allOff = {
  'search.fails': false,
  'search.slow': false,
  'assistant.fails': false,
  'assistant.slow': false,
  'assistant.drops': false,
}

// Turns this Dev switch on or off for every server, from their next request.
export function setDevSwitch(name: keyof typeof allOff, on: boolean) {
  writeFileSync(devSwitchesFile, stringify({ ...parse(readFileSync(devSwitchesFile, 'utf8')), [name]: on }))
}

// Turns every Dev switch off. The suite does it when it starts, and after each spec.
export const resetDevSwitches = () => writeFileSync(devSwitchesFile, stringify(allOff))
