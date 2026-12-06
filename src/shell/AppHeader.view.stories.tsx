import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { AppHeader } from './AppHeader.view'

const meta = { component: AppHeader } satisfies Meta<typeof AppHeader>
export default meta

export const ShowsTheTitle: StoryObj<typeof meta> = {
  args: { title: 'Atlas' },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Atlas' })).toBeVisible()
  },
}

export const ShowsTheNavBesideTheTitle: StoryObj<typeof meta> = {
  args: { title: 'Atlas', children: <nav>Nav goes here</nav> },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('navigation')).toHaveTextContent('Nav goes here')
  },
}
