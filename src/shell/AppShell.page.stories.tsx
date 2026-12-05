import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { AppShell } from './AppShell.page'
import type { Manifest } from './manifest.logic'

// What every page sits in, its real Session on the Fakes: the nav shows the features each story's
// `parameters.manifest` allows, at the Fake Addresses.
const meta = { component: AppShell } satisfies Meta<typeof AppShell>
export default meta

type Story = StoryObj<typeof meta>

export const AllFeaturesAvailable: Story = {
  parameters: { manifest: ['search', 'assistant'] satisfies Manifest },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'UI Factory' })).toBeVisible()
    await expect(canvas.getByRole('navigation')).toBeVisible()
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
    await expect(canvas.queryAllByRole('link')).toHaveLength(0)
  },
}

export const ShowsThePageUnderTheHeader: Story = {
  args: { children: <main>The page goes here</main> },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('main')).toHaveTextContent('The page goes here')
  },
}
