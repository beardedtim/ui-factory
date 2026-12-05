import { createServerFn } from '@tanstack/react-start'
import { assistantApiUrl } from './assistant.server'

// The base URL of the Assistant API, from the server's settings. Runs on the server, so changing the setting needs
// no rebuild.
export const getAssistantApiUrl = createServerFn().handler(() => assistantApiUrl())
