import { createServerFn } from '@tanstack/react-start'
import { readManifest } from './manifest.server'

// The features available to this user. Runs on the server; replace readManifest to talk to a real API.
export const getManifest = createServerFn().handler(() => readManifest())
