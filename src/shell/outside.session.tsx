import { createContext, use, type ReactNode } from 'react'
import type { AssistantApi } from '../assistant/assistant.logic'
import { AssistantOutside, type ShownWidget } from '../assistant/useAssistant.session'
import type { ReadDocument } from '../documents/readDocument.logic'
import { DocumentsOutside } from '../documents/useDocument.session'
import type { SearchDocuments } from '../search/search.logic'
import { SearchOutside } from '../search/useSearch.session'
import type { Addresses } from './addresses.logic'
import type { Manifest } from './manifest.logic'

const ManifestContext = createContext<Manifest | undefined>(undefined)
const AddressesContext = createContext<Addresses | undefined>(undefined)

// The one provider: what every Session below it reaches outside. The app's root route fills it with the real things
// (the Manifest the server answered, the app's Addresses, the app's search, how the app reads documents and the
// Assistant API the server's settings name); the one Storybook decorator (.storybook/withOutside.tsx) fills it with
// Fakes. Both hand it the Widgets the app has, each by its declaration, for the Assistant to draw when the Assistant
// API opens one.
export function Outside({
  manifest,
  addresses,
  searchDocuments,
  readDocument,
  assistantApi,
  widgets,
  children,
}: {
  manifest: Manifest
  addresses: Addresses
  searchDocuments: SearchDocuments
  readDocument: ReadDocument
  assistantApi: AssistantApi
  widgets: readonly ShownWidget[]
  children: ReactNode
}) {
  return (
    <ManifestContext value={manifest}>
      <AddressesContext value={addresses}>
        <SearchOutside searchDocuments={searchDocuments}>
          <DocumentsOutside readDocument={readDocument}>
            <AssistantOutside assistantApi={assistantApi} widgets={widgets}>
              {children}
            </AssistantOutside>
          </DocumentsOutside>
        </SearchOutside>
      </AddressesContext>
    </ManifestContext>
  )
}

// The features available to this user.
export function useManifest(): Manifest {
  const manifest = use(ManifestContext)
  if (!manifest) throw new Error('useManifest needs an Outside above it')
  return manifest
}

// Where the app's pages are.
export function useAddresses(): Addresses {
  const addresses = use(AddressesContext)
  if (!addresses) throw new Error('useAddresses needs an Outside above it')
  return addresses
}
