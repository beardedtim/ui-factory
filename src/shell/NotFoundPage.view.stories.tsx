import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { NotFoundPage } from './NotFoundPage.view'

// A home address the app does not use, so the story shows the page links wherever it is told to.
const meta = { component: NotFoundPage, args: { homeHref: '/start' } } satisfies Meta<typeof NotFoundPage>
export default meta

export const SaysThePageWasNotFound: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Page not found' })).toBeVisible()
    await expect(canvas.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/start')
  },
}
