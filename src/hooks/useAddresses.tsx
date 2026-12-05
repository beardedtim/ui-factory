import { createContext, use, type ReactNode } from 'react'
import type { Addresses } from '../core/addresses'

const AddressesContext = createContext<Addresses | undefined>(undefined)

// Makes the app's Addresses available to useAddresses below it.
export function AddressesProvider({ addresses, children }: { addresses: Addresses; children: ReactNode }) {
  return <AddressesContext value={addresses}>{children}</AddressesContext>
}

// The app's Addresses, as handed down by the app.
export function useAddresses(): Addresses {
  const addresses = use(AddressesContext)
  if (!addresses) throw new Error('useAddresses needs an AddressesProvider above it')
  return addresses
}
