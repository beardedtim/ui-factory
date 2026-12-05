import { createContext, use, type ReactNode } from 'react'
import type { SearchDocuments } from '../search/search.logic'
import { SearchOutside } from '../search/useSearch.session'
import type { Addresses } from './addresses.logic'
import type { Manifest } from './manifest.logic'

const ManifestContext = createContext<Manifest | undefined>(undefined)
const AddressesContext = createContext<Addresses | undefined>(undefined)

// The one provider: what every Session below it reaches outside. The app's root route fills it with the real things
// (the Manifest the server answered, the app's Addresses and the app's search); the one Storybook decorator
// (.storybook/withOutside.tsx) fills it with Fakes.
export function Outside({
  manifest,
  addresses,
  searchDocuments,
  children,
}: {
  manifest: Manifest
  addresses: Addresses
  searchDocuments: SearchDocuments
  children: ReactNode
}) {
  return (
    <ManifestContext value={manifest}>
      <AddressesContext value={addresses}>
        <SearchOutside searchDocuments={searchDocuments}>{children}</SearchOutside>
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
