import { readDocumentContract } from './readDocument.logic.contract'
import { fixtureReadDocument } from './fixtureDocuments.edge'

readDocumentContract('the fixture documents', async (documents) => fixtureReadDocument(documents))
