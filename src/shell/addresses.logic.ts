import type { FeatureId } from './manifest.logic'

// Where pages are in the app. Only the shell's edge files know them (addresses.edge.ts); the one provider hands them
// to whatever links there.
export type Addresses = {
  // The address of the home page.
  home: string
  // The address of each feature's page.
  features: Record<FeatureId, string>
  // The address of the Conversation with this id in the Assistant, or of a new Conversation.
  conversation: (conversationId?: string) => string
}
