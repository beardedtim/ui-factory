// Every feature the app knows how to show.
export const featureIds = ['search', 'assistant'] as const

export type FeatureId = (typeof featureIds)[number]

// The features this user can use, as the Manifest answer lists them (manifestAnswer.logic.ts).
export type Manifest = FeatureId[]
