import { askModelContract } from './askModel.contract'
import { fakeModel } from './fakeModel'

askModelContract('the fake model', async (script) => fakeModel(script).ask)
