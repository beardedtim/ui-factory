import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { NavLinks } from './NavLinks.view'

const meta = { component: NavLinks } satisfies Meta<typeof NavLinks>
export default meta

export const ShowsALinkForEachFeature: StoryObj<typeof meta> = {
  args: {
    links: [
      { title: 'Search', href: '/search' },
      { title: 'Assistant', href: '/assistant' },
    ],
  },
  play: async ({ canvas }) => {
    const nav = canvas.getByRole('navigation')
    await expect(nav).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search')
    await expect(canvas.getByRole('link', { name: 'Assistant' })).toHaveAttribute('href', '/assistant')
  },
}

export const ShowsNoLinksWithoutFeatures: StoryObj<typeof meta> = {
  args: { links: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryAllByRole('link')).toHaveLength(0)
  },
}
