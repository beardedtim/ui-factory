import { allOff } from '../server/devSwitches.server'
import { engineContract } from './engine.logic.contract'
import { scriptEngine } from './scriptEngine.logic'

// The script's own Questions for each task: its default Reply, "research X" and "search for X".
engineContract('the scripted Engine', (task) => ({
  engine: scriptEngine({ switches: () => allOff }),
  question:
    task.does === 'answers' ? 'hello' : task.does === 'looks up' ? `research ${task.query}` : `search for ${task.query}`,
}))
