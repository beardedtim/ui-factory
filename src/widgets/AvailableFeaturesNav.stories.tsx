import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { AvailableFeaturesNav } from './AvailableFeaturesNav'
import { withAddresses } from './withAddresses'
import { withManifest } from './withManifest'

const meta = { component: AvailableFeaturesNav, decorators: [withAddresses] } satisfies Meta<typeof AvailableFeaturesNav>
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
    await expect(canvas.queryAllByRole('link')).toHaveLength(0)
  },
}
