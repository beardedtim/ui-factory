import { readDocumentContract } from './readDocument.logic.contract'
import { fakeReadDocument } from './fakeReadDocument.logic'

readDocumentContract('the fake documents', async (documents) => fakeReadDocument({ documents }))
