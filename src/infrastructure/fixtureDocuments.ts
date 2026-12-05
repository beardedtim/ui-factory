import type { Document } from '../core/search'
import type { FindDocuments } from '../server/findDocuments'

// Finds documents in the fixture (the server's `FindDocuments`), or in these documents: those whose title or snippet
// contains the Query, ignoring case, in the fixture's order. An empty Query finds nothing. A real documents API would be
// an Adapter of its own beside this one, doing its own search.
export const fixtureDocuments =
  (documents: Document[] = fixture): FindDocuments =>
  async (query) => {
    const wanted = query.toLowerCase()
    if (!wanted) return []
    return documents.filter(({ title, snippet }) => `${title}\n${snippet}`.toLowerCase().includes(wanted))
  }

// The fixture: the documents found until a real documents API replaces it.
const fixture: Document[] = [
  { id: '1', title: 'Annual Leave Policy', type: 'Policy', snippet: 'How many days off you get each year and how to book them.' },
  { id: '2', title: 'Remote Working Policy', type: 'Policy', snippet: 'Who can work from home, and the equipment we provide.' },
  { id: '3', title: 'Expenses Policy', type: 'Policy', snippet: 'What you can claim back and how quickly it is paid.' },
  { id: '4', title: 'Travel Guidelines', type: 'Guide', snippet: 'Booking trains and hotels in line with the travel policy.' },
  { id: '5', title: 'Data Protection Policy', type: 'Policy', snippet: 'How we store, share and delete personal data.' },
  { id: '6', title: 'Annual Report 2025', type: 'Report', snippet: 'Revenue, headcount and highlights from the year.' },
  { id: '7', title: 'Quarterly Sales Report', type: 'Report', snippet: 'Sales by region for the last three months.' },
  { id: '8', title: 'Customer Satisfaction Survey', type: 'Report', snippet: 'What customers told us about support and delivery.' },
  { id: '9', title: 'Incident Report: Website Outage', type: 'Report', snippet: 'Why the website was down for two hours and what we changed.' },
  { id: '10', title: 'New Starter Guide', type: 'Guide', snippet: 'Everything you need in your first week.' },
  { id: '11', title: 'Brand Guidelines', type: 'Guide', snippet: 'Our logo, colours and tone of voice.' },
  { id: '12', title: 'Security Awareness Training', type: 'Guide', snippet: 'Spotting phishing emails and how to report them.' },
  { id: '13', title: 'Office Move Announcement', type: 'Memo', snippet: 'We move to the new office on the first of March.' },
  { id: '14', title: 'Holiday Opening Hours', type: 'Memo', snippet: 'When the office and support desk are open over the holidays.' },
  { id: '15', title: 'Pension Scheme Update', type: 'Memo', snippet: 'Changes to employer contributions from April.' },
  { id: '16', title: 'Supplier Contract Template', type: 'Template', snippet: 'The standard terms we offer new suppliers.' },
  { id: '17', title: 'Meeting Notes Template', type: 'Template', snippet: 'Agenda, decisions and actions for team meetings.' },
  { id: '18', title: 'Risk Register', type: 'Report', snippet: 'The top risks to the business and who owns each one.' },
  { id: '19', title: 'Code of Conduct', type: 'Policy', snippet: 'How we expect everyone to behave at work.' },
  { id: '20', title: 'Accessibility Statement', type: 'Policy', snippet: 'How our products meet accessibility standards and how to report a problem.' },
]
