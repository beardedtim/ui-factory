import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { FeatureCards } from './FeatureCards.view'

const meta = { component: FeatureCards } satisfies Meta<typeof FeatureCards>
export default meta

export const ShowsACardLinkingToEachFeature: StoryObj<typeof meta> = {
  args: {
    links: [
      { title: 'Search', href: '/search' },
      { title: 'Assistant', href: '/assistant' },
    ],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search')
    await expect(canvas.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/assistant')
    await expect(canvas.queryByText('No features are available')).not.toBeInTheDocument()
  },
}

export const SaysWhenNoFeaturesAreAvailable: StoryObj<typeof meta> = {
  args: { links: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No features are available')).toBeVisible()
    await expect(canvas.queryAllByRole('link')).toHaveLength(0)
  },
}
