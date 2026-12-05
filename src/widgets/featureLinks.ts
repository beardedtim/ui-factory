import type { FeatureId, Manifest } from '../core/manifest'

const featureLinks: Record<FeatureId, { title: string; href: string }> = {
  search: { title: 'Search', href: '/search' },
  assistant: { title: 'Assistant', href: '/assistant' },
}

export const linksTo = (manifest: Manifest) => manifest.map((id) => featureLinks[id])

// The address of the Conversation with this id in the Assistant, or of a new Conversation.
export const conversationHref = (conversationId?: string) =>
  conversationId ? `${featureLinks.assistant.href}/${encodeURIComponent(conversationId)}` : featureLinks.assistant.href
