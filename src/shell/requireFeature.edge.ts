import { redirect } from '@tanstack/react-router'
import type { FeatureId, Manifest } from './manifest.logic'

// A route's beforeLoad: opening a feature that is switched off sends the user home, silently.
export const requireFeature =
  (id: FeatureId) =>
  ({ context }: { context: { manifest: Manifest } }) => {
    if (!context.manifest.includes(id)) throw redirect({ to: '/' })
  }
