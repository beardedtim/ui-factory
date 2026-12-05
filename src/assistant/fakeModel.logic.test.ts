import { askModelContract } from './askModel.logic.contract'
import { fakeModel } from './fakeModel.logic'

askModelContract('the fake model', async (script) => fakeModel(script).ask)
