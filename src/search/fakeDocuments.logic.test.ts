import { findDocumentsContract } from './findDocuments.logic.contract'
import { fakeDocuments } from './fakeDocuments.logic'

findDocumentsContract('the fake documents', async (documents) => fakeDocuments(documents))
