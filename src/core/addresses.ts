import type { FeatureId } from './manifest'

// Where pages are in the app. Only the app knows them; it hands them down to the widgets and pages that link there.
export type Addresses = {
  // The address of the home page.
  home: string
  // The address of each feature's page.
  features: Record<FeatureId, string>
  // The address of the Conversation with this id in the Assistant, or of a new Conversation.
  conversation: (conversationId?: string) => string
}
