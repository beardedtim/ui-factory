import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { withAddresses } from '../widgets/withAddresses'
import { withManifest } from '../widgets/withManifest'
import { HomePage } from './HomePage'

const meta = { component: HomePage, decorators: [withAddresses] } satisfies Meta<typeof HomePage>
export default meta

export const ACardForEachAvailableFeature: StoryObj<typeof meta> = {
  decorators: [withManifest(['search', 'assistant'])],
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: 'Search' })).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Assistant' })).toBeVisible()
  },
}
