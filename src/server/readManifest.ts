// How the server reads the Manifest, in its own words. An Adapter in infrastructure does the reading for each outside
// system that says which features a user may use, and keeps the Contract test beside this file
// (readManifest.contract.ts).

// Reads the ids of the features this user may use, as the outside system lists them; the server keeps only those the
// app knows (manifest.server.ts). Throws if it cannot read them.
export type ReadManifest = () => Promise<string[]>
