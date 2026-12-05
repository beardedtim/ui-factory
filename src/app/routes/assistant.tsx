import { createFileRoute } from '@tanstack/react-router'
import { AssistantPage } from '../../pages/AssistantPage'
import { requireFeature } from '../requireFeature'

export const Route = createFileRoute('/assistant')({ beforeLoad: requireFeature('assistant'), component: AssistantPage })
