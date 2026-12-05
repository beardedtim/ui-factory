import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { AvailableFeaturesCards } from './AvailableFeaturesCards'
import { withAddresses } from './withAddresses'
import { withManifest } from './withManifest'

const meta = { component: AvailableFeaturesCards, decorators: [withAddresses] } satisfies Meta<typeof AvailableFeaturesCards>
export default meta

export const AllFeaturesAvailable: StoryObj<typeof meta> = {
  decorators: [withManifest(['search', 'assistant'])],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/find')
    await expect(canvas.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/ask')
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
