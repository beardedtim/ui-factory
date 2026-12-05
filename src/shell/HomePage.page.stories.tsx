import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { HomePage } from './HomePage.page'
import type { Manifest } from './manifest.logic'

// The home page, its real Session on the Fakes: a card for each feature the story's `parameters.manifest` allows, at
// the Fake Addresses.
const meta = { component: HomePage } satisfies Meta<typeof HomePage>
export default meta

type Story = StoryObj<typeof meta>

export const ACardForEachAvailableFeature: Story = {
  parameters: { manifest: ['search', 'assistant'] satisfies Manifest },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/find')
    await expect(canvas.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/ask')
  },
}

export const OneFeatureAvailable: Story = {
  parameters: { manifest: ['search'] satisfies Manifest },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toBeVisible()
    await expect(canvas.queryByRole('link', { name: 'Assistant' })).not.toBeInTheDocument()
  },
}

export const NoFeaturesAvailable: Story = {
  parameters: { manifest: [] satisfies Manifest },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No features are available')).toBeVisible()
  },
}
