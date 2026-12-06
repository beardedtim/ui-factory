import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import type { Document } from './document.logic'
import { DocumentContent, DocumentView } from './DocumentView.view'

// One story per Document state, each on a literal Document Screen, in the panel beside the results on /search; and the
// document alone.
const meta = { component: DocumentView, args: { close: fn(), retry: fn() } } satisfies Meta<typeof DocumentView>
export default meta

type Story = StoryObj<typeof meta>

const outage: Document = {
  id: '9',
  title: 'Incident Report: Website Outage',
  type: 'Report',
  summary: 'The website was down for two hours.',
  body: { format: 'markdown', text: '## What happened\n\nThe certificate **expired** overnight.' },
}

const panel = (canvas: { getByRole: (role: 'complementary', options: { name: string }) => HTMLElement }) =>
  canvas.getByRole('complementary', { name: 'Document' })

export const Closed: Story = {
  args: { state: { kind: 'closed' } },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('complementary', { name: 'Document' })).toBeNull()
  },
}

export const Loading: Story = {
  args: { state: { kind: 'loading', id: '9' } },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('status')).toHaveTextContent('Loading the document…')
  },
}

export const Shown: Story = {
  args: { state: { kind: 'shown', id: '9', document: outage } },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
    await expect(panel(canvas)).toHaveTextContent('Report')
    await expect(await canvas.findByRole('heading', { name: 'What happened' })).toBeVisible()
    await expect(canvas.getByText('expired', { selector: 'strong' })).toBeVisible()
    await expect(canvas.queryByText('The website was down for two hours.')).toBeNull()

    await userEvent.click(canvas.getByRole('button', { name: 'Close the document' }))

    await expect(args.close).toHaveBeenCalledOnce()
  },
}

export const Missing: Story = {
  args: { state: { kind: 'missing', id: '99' } },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText("This document doesn't exist")).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Close the document' }))

    await expect(args.close).toHaveBeenCalledOnce()
  },
}

export const FailedWithTryAgain: Story = {
  args: { state: { kind: 'failed', id: '9' } },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText("This document couldn't be loaded")).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Try again' }))

    await expect(args.retry).toHaveBeenCalledOnce()
    await expect(args.close).not.toHaveBeenCalled()
  },
}

// The document alone, as each place that shows one wraps it with its own way to leave it, such as "Back to results" in
// the Workspace's Search (AssistantPageWorkspace.page.stories.tsx): no button of its own.
export const ContentAlone: Story = {
  args: { state: { kind: 'shown', id: '9', document: outage } },
  render: ({ state, retry }) => <DocumentContent state={state} retry={retry} />,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('heading', { name: 'Incident Report: Website Outage' })).toBeVisible()
    await expect(canvas.getByText('Report', { exact: true })).toBeVisible()
    await expect(canvas.queryByRole('button')).toBeNull()
  },
}
