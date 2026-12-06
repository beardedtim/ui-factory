import { createServerFn } from '@tanstack/react-start'
import { readDocument } from '../shell/wiring.server.edge'
import type { ReadDocument } from './readDocument.logic'

// The document answer as a server function: it runs on the server, and the browser calls it over the network.
const readOnServer = createServerFn()
  .validator((id: string) => id)
  .handler(({ data }) => readDocument(data))

// The document with the id, as the app's Documents sessions read it.
export const readDocumentOnServer: ReadDocument = (id) => readOnServer({ data: id })
