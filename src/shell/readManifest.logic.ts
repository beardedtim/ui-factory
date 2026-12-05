// How the server reads the Manifest, in its own words. An Adapter, an edge file, does the reading for each outside
// system that says which features a user may use, and keeps the Contract test beside this file
// (readManifest.logic.contract.ts).

// Reads the ids of the features this user may use, as the outside system lists them; the server keeps only those the
// app knows (manifestAnswer.logic.ts). Throws if it cannot read them.
export type ReadManifest = () => Promise<string[]>
