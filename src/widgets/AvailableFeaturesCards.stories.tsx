import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { AvailableFeaturesCards } from './AvailableFeaturesCards'
import { withManifest } from './withManifest'

const meta = { component: AvailableFeaturesCards } satisfies Meta<typeof AvailableFeaturesCards>
export default meta

export const AllFeaturesAvailable: StoryObj<typeof meta> = {
  decorators: [withManifest(['search', 'assistant'])],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search')
    await expect(canvas.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/assistant')
  },
}

export const OneFeatureAvailable: StoryObj<typeof meta> = {
  decorators: [withManifest(['search'])],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toBeVisible()
    await expect(canvas.queryByRole('link', { name: 'Assistant' })).not.toBeInTheDocument()
  },
}

export const NoFeaturesAvailable: StoryObj<typeof meta> = {
  decorators: [withManifest([])],
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No features are available')).toBeVisible()
  },
}
