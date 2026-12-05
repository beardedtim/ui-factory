import type { Decorator } from '@storybook/react-vite'
import type { Manifest } from '../core/manifest'
import { ManifestProvider } from '../hooks/useManifest'

// Storybook decorator: renders a widget story as if the BFF had served this Manifest.
export const withManifest =
  (manifest: Manifest): Decorator =>
  (Story) => (
    <ManifestProvider manifest={manifest}>
      <Story />
    </ManifestProvider>
  )
