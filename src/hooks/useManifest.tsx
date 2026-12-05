import { createContext, use, type ReactNode } from 'react'
import type { Manifest } from '../core/manifest'

const ManifestContext = createContext<Manifest | undefined>(undefined)

// Makes the Manifest available to useManifest below it.
export function ManifestProvider({ manifest, children }: { manifest: Manifest; children: ReactNode }) {
  return <ManifestContext value={manifest}>{children}</ManifestContext>
}

// The features available to this user, as loaded by the root route.
export function useManifest(): Manifest {
  const manifest = use(ManifestContext)
  if (!manifest) throw new Error('useManifest needs a ManifestProvider above it')
  return manifest
}
