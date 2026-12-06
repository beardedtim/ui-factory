import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, waitFor, within } from 'storybook/test'
import { HistoryList } from './HistoryList.view'

const meta = {
  component: HistoryList,
  args: { state: { kind: 'loading' }, onOpen: fn(), onRetry: fn(), onRename: fn(), onDelete: fn(), changeFailed: false },
} satisfies Meta<typeof HistoryList>
export default meta

const report = { id: 'c2', title: 'search for report', href: '/assistant/c2', current: true }
const policy = { id: 'c1', title: 'search for policy', href: '/assistant/c1', current: false }

export const Loading: StoryObj<typeof meta> = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Loading conversations…')).toBeVisible()
  },
}

export const NoConversationsYet: StoryObj<typeof meta> = {
  args: { state: { kind: 'loaded', conversations: [] } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No conversations yet')).toBeVisible()
    await expect(canvas.queryByRole('list')).toBeNull()
  },
}

export const ListsConversationsInOrderMarkingTheCurrentOne: StoryObj<typeof meta> = {
  args: { state: { kind: 'loaded', conversations: [report, policy] } },
  play: async ({ canvas }) => {
    const links = canvas.getAllByRole('link')
    await expect(links.map((link) => link.textContent)).toEqual(['search for report', 'search for policy'])
    await expect(links.map((link) => link.getAttribute('href'))).toEqual(['/assistant/c2', '/assistant/c1'])
    await expect(canvas.getByRole('link', { name: 'search for report' })).toHaveAttribute('aria-current', 'page')
    await expect(canvas.getByRole('link', { name: 'search for policy' })).not.toHaveAttribute('aria-current')
  },
}

export const SwitchingConversations: StoryObj<typeof meta> = {
  args: { state: { kind: 'loaded', conversations: [report, policy] } },
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('link', { name: 'search for policy' }))

    await expect(args.onOpen.mock.calls).toEqual([['c1']])
  },
}

export const HistoryFailsToLoad: StoryObj<typeof meta> = {
  args: { state: { kind: 'failed' } },
  play: async ({ args, canvas, userEvent }) => {
    await expect(canvas.getByText("Couldn't load conversations")).toBeVisible()

    await userEvent.click(canvas.getByRole('button', { name: 'Retry' }))

    await expect(args.onRetry).toHaveBeenCalledOnce()
  },
}

const loaded = { state: { kind: 'loaded' as const, conversations: [report, policy] } }
// The confirmation dialog opens over the page, outside the story's canvas.
const page = within(document.body)

export const Renaming: StoryObj<typeof meta> = {
  args: loaded,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Rename search for policy' }))
    const title = canvas.getByRole('textbox', { name: 'Conversation title' })
    await expect(title).toHaveFocus()
    await expect(title).toHaveValue('search for policy')

    await userEvent.clear(title)
    await userEvent.type(title, 'Policy review{Enter}')

    await expect(args.onRename.mock.calls).toEqual([['c1', 'Policy review']])
    await expect(canvas.queryByRole('textbox')).toBeNull()
    // The new title shows once the API confirms it, as the next `state`.
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Rename search for policy' })).toHaveFocus()
  },
}

export const CancellingARename: StoryObj<typeof meta> = {
  args: loaded,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Rename search for policy' }))
    await userEvent.type(canvas.getByRole('textbox', { name: 'Conversation title' }), ' and more{Escape}')

    await expect(args.onRename).not.toHaveBeenCalled()
    await expect(canvas.queryByRole('textbox')).toBeNull()
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toBeVisible()
    // The keyboard user carries on from where they started renaming.
    await expect(canvas.getByRole('button', { name: 'Rename search for policy' })).toHaveFocus()
  },
}

export const LeavingTheTitleField: StoryObj<typeof meta> = {
  args: loaded,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Rename search for report' }))
    await userEvent.type(canvas.getByRole('textbox', { name: 'Conversation title' }), ' and more')

    await userEvent.tab()

    await expect(args.onRename).not.toHaveBeenCalled()
    await expect(canvas.queryByRole('textbox')).toBeNull()
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toHaveFocus()
  },
}

export const DeletingAConversation: StoryObj<typeof meta> = {
  args: loaded,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })
    await expect(args.onDelete).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    await expect(args.onDelete.mock.calls).toEqual([['c1']])
    await waitFor(() => expect(page.queryByRole('alertdialog')).toBeNull())
  },
}

export const CancellingADelete: StoryObj<typeof meta> = {
  args: loaded,
  play: async ({ args, canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete search for policy' }))
    const dialog = await page.findByRole('alertdialog', { name: 'Delete this conversation?' })

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(page.queryByRole('alertdialog')).toBeNull())
    await expect(args.onDelete).not.toHaveBeenCalled()
    await expect(canvas.getByRole('link', { name: 'search for policy' })).toBeVisible()
  },
}

export const RenameOrDeleteFails: StoryObj<typeof meta> = {
  args: { ...loaded, changeFailed: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent("Couldn't save the change, try again")
    await expect(canvas.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'search for report',
      'search for policy',
    ])
  },
}
