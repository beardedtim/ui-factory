import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import type { Document } from '../core/search'
import { withSearch } from '../widgets/withSearch'
import { SearchPage } from './SearchPage'

const meta = { component: SearchPage } satisfies Meta<typeof SearchPage>
export default meta

const leavePolicy: Document = { id: '1', title: 'Leave Policy', type: 'Policy', snippet: 'How to book time off.' }

export const SearchesTheDocuments: StoryObj<typeof meta> = {
  decorators: [withSearch({ results: { policy: [leavePolicy] } })],
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.getByRole('heading', { name: 'Search' })).toBeVisible()

    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search' }), 'policy')

    await expect(await canvas.findByText('Leave Policy')).toBeVisible()
  },
}
