import { allOff } from '../shell/devSwitches.logic'
import { engineContract } from './engine.logic.contract'
import { scriptEngine } from './scriptEngine.logic'
import { searchScript } from '../search/searchScript.logic'

// The script's own Questions for each task, with the part of it that tries Search: its default Reply, "research X" and
// "search for X".
engineContract('the scripted Engine', (task) => ({
  engine: scriptEngine({ switches: () => allOff, scripts: [searchScript()] }),
  question:
    task.does === 'answers' ? 'hello' : task.does === 'looks up' ? `research ${task.query}` : `search for ${task.query}`,
}))
