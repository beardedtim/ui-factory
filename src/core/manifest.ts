// Every feature the app knows how to show.
export const featureIds = ['search', 'assistant'] as const

export type FeatureId = (typeof featureIds)[number]

// The features the BFF says this user can use.
export type Manifest = FeatureId[]
