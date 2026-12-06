import { createServerFn } from '@tanstack/react-start'
import { assistantApiUrl } from '../assistant/assistantApiUrl.edge'
import { manifest } from './wiring.server.edge'

// The app's server functions: each runs on the server, and the browser calls it over the network.

// The features available to this user.
export const getManifest = createServerFn().handler(() => manifest())

// The base URL of the Assistant API, from the server's settings, so changing the setting needs no rebuild.
export const getAssistantApiUrl = createServerFn().handler(() => assistantApiUrl())
