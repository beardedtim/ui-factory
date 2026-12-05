import { createFileRoute } from '@tanstack/react-router'
import { searchRoute } from '../../search/searchRoute.edge'

export const Route = createFileRoute('/search')(searchRoute)
