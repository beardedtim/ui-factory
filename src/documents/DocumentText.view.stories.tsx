import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, waitFor } from 'storybook/test'
import { DocumentText } from './DocumentText.view'

// A document's whole text, formatted and read-only.
const meta = { component: DocumentText } satisfies Meta<typeof DocumentText>
export default meta

type Story = StoryObj<typeof meta>

export const FormatsMarkdown: Story = {
  args: {
    body: {
      format: 'markdown',
      text: [
        '## What happened',
        'The certificate **expired** *overnight*.',
        '- Renew automatically',
        '- Alert early',
        '',
        '1. Expired',
        '2. Renewed',
        '',
        'Read [how certificates work](https://letsencrypt.org/how-it-works/).',
      ].join('\n'),
    },
  },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole('heading', { level: 2, name: 'What happened' })).toBeVisible()
    await expect(canvas.getByText('expired', { selector: 'strong' })).toBeVisible()
    await expect(canvas.getByText('overnight', { selector: 'em' })).toBeVisible()
    const [bullets, numbers] = canvas.getAllByRole('list')
    await expect(bullets.tagName).toBe('UL')
    await expect(bullets).toHaveTextContent('Renew automaticallyAlert early')
    await expect(numbers.tagName).toBe('OL')
    await expect(numbers).toHaveTextContent('ExpiredRenewed')
    const link = canvas.getByRole('link', { name: 'how certificates work' })
    await expect(link).toHaveAttribute('href', 'https://letsencrypt.org/how-it-works/')
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
  },
}

export const IsReadOnly: Story = {
  args: { body: { format: 'markdown', text: 'Annual leave is **25 days**.' } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    const text = await canvas.findByText(/Annual leave is/)
    await waitFor(() => expect(canvasElement.querySelector('[contenteditable]')).toHaveAttribute('contenteditable', 'false'))

    await userEvent.click(text)
    await userEvent.keyboard('more')

    await expect(text.parentElement).toHaveTextContent(/^Annual leave is 25 days\.$/)
  },
}
