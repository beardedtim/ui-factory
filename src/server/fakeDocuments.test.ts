import { findDocumentsContract } from './findDocuments.contract'
import { fakeDocuments } from './fakeDocuments'

findDocumentsContract('the fake documents', async (documents) => fakeDocuments(documents))
