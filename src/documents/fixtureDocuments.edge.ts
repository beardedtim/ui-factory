import type { Document } from './document.logic'
import type { ReadDocument } from './readDocument.logic'

// Reads documents from the fixture (Documents' `ReadDocument`), or from these documents: the one with the id, or none.
// A real documents API would be an Adapter of its own beside this one.
export const fixtureReadDocument =
  (documents: Document[] = documentsFixture): ReadDocument =>
  async (id) =>
    documents.find((document) => document.id === id) ?? null

// A document of the fixture, with the snippet Search shows for it (src/search/fixtureDocuments.edge.ts finds them).
export type FixtureDocument = Document & { snippet: string }

// A markdown body. Each paragraph is one line: the text shows a line break inside a paragraph as one.
const markdown = (text: string) => ({ format: 'markdown', text: text.trim() }) as const

// The fixture: the organisation's documents until a real documents API replaces it, which both finds and reads them.
export const documentsFixture: FixtureDocument[] = [
  {
    id: '1',
    title: 'Annual Leave Policy',
    type: 'Policy',
    snippet: 'How many days off you get each year and how to book them.',
    summary: 'Everyone gets 25 days of annual leave plus public holidays, booked in the HR system with two weeks notice.',
    body: markdown(`
Everyone who works for us gets **25 days** of annual leave a year, plus public holidays. Part-time colleagues get the same, in proportion to the hours they work.

## Booking leave

1. Ask your manager before you book anything you can't cancel.
2. Book the days in the HR system at least **two weeks** ahead.
3. Wait for your manager to approve them: most are approved within two working days.

## Carrying days over

You may carry up to *five days* into the next year. Anything more is lost on the 31st of December, unless your manager agreed otherwise in writing.

The government's guidance on [holiday entitlement](https://www.gov.uk/holiday-entitlement-rights) explains the legal minimum.
`),
  },
  {
    id: '2',
    title: 'Remote Working Policy',
    type: 'Policy',
    snippet: 'Who can work from home, and the equipment we provide.',
    summary: 'Most roles may work from home up to three days a week; we provide a laptop, a screen and a chair.',
    body: markdown(`
Most roles may work from home up to three days a week, agreed with your manager.

We provide a laptop, a screen and a chair. Ask the IT desk for anything else you need.
`),
  },
  {
    id: '3',
    title: 'Expenses Policy',
    type: 'Policy',
    snippet: 'What you can claim back and how quickly it is paid.',
    summary: 'Claim travel, meals while travelling and approved equipment within 30 days; claims are paid with the next salary.',
    body: markdown(`
You can claim back travel, meals while travelling and equipment your manager approved.

Submit each claim with its receipt within **30 days**. Approved claims are paid with your next salary.
`),
  },
  {
    id: '4',
    title: 'Travel Guidelines',
    type: 'Guide',
    snippet: 'Booking trains and hotels in line with the travel policy.',
    summary: 'Book standard-class trains and hotels under the nightly limit through the travel portal.',
    body: markdown(`
Book trains in standard class, and hotels under the nightly limit, through the travel portal. Travel first class only on journeys over four hours.
`),
  },
  {
    id: '5',
    title: 'Data Protection Policy',
    type: 'Policy',
    snippet: 'How we store, share and delete personal data.',
    summary: 'Personal data is kept only as long as needed, shared only with approved suppliers, and breaches are reported within a day.',
    body: markdown(`
We keep personal data only as long as we need it, and share it only with suppliers we have approved.

Report a suspected breach to the data protection officer **within 24 hours**.
`),
  },
  {
    id: '6',
    title: 'Annual Report 2025',
    type: 'Report',
    snippet: 'Revenue, headcount and highlights from the year.',
    summary: 'Revenue grew 12% to £48m, headcount reached 410, and the new office opened.',
    body: markdown(`
Revenue grew **12%** to £48m, and headcount reached 410.

## Highlights

- We opened the new office.
- We launched the customer portal.
- Customer satisfaction rose for the third year running.
`),
  },
  {
    id: '7',
    title: 'Quarterly Sales Report',
    type: 'Report',
    snippet: 'Sales by region for the last three months.',
    summary: 'Sales rose in the North and fell slightly in the South over the last quarter.',
    body: markdown(`
Sales rose 8% in the North and fell 2% in the South. The Midlands held steady.
`),
  },
  {
    id: '8',
    title: 'Customer Satisfaction Survey',
    type: 'Report',
    snippet: 'What customers told us about support and delivery.',
    summary: 'Customers rated support highly but want faster delivery.',
    body: markdown(`
Customers rated our support 4.5 out of 5, and delivery 3.8. Most comments asked for faster delivery.
`),
  },
  {
    id: '9',
    title: 'Incident Report: Website Outage',
    type: 'Report',
    snippet: 'Why the website was down for two hours and what we changed.',
    summary:
      'An expired certificate took the website down for two hours on the 14th of May; renewal is now automated and alerts were added.',
    body: markdown(`
On the **14th of May**, the website was down for *two hours*, from 09:10 to 11:12. No customer data was lost.

## What happened

The certificate that secures the website expired overnight. Browsers refused to open the site, and the status page, served from the same place, went down with it.

## Timeline

1. 09:10: the certificate expires, and the first customers report errors.
2. 09:25: the on-call engineer is paged.
3. 10:40: a new certificate is issued.
4. 11:12: the website is back for everyone.

## What we changed

- Certificates now **renew automatically**, thirty days before they expire.
- An alert fires when any certificate has less than *fourteen days* left.
- The status page moved to a separate provider, so it stays up when the website is down.

## Lessons

Renewing by hand relied on one person's calendar. Read more about [how certificates work](https://letsencrypt.org/how-it-works/) on the Let's Encrypt website.
`),
  },
  {
    id: '10',
    title: 'New Starter Guide',
    type: 'Guide',
    snippet: 'Everything you need in your first week.',
    summary: 'What to expect in your first week: your laptop, your buddy, the training to finish and who to ask.',
    body: markdown(`
Welcome! This guide covers *everything you need* in your first week.

## Your first day

- Collect your **laptop** from the IT desk.
- Meet your buddy, who will show you around.
- Join the team's chat channels.

## By the end of the week

1. Finish the security awareness training.
2. Read the code of conduct.
3. Book a coffee with your manager.

If you get stuck, ask your buddy or the [HR team](https://example.com/hr).
`),
  },
  {
    id: '11',
    title: 'Brand Guidelines',
    type: 'Guide',
    snippet: 'Our logo, colours and tone of voice.',
    summary: 'How to use the logo and colours, and how to write in our plain, friendly tone of voice.',
    body: markdown(`
Use the logo on a white or navy background only, with space around it.

Write plainly and kindly: short sentences, everyday words, no jargon.
`),
  },
  {
    id: '12',
    title: 'Security Awareness Training',
    type: 'Guide',
    snippet: 'Spotting phishing emails and how to report them.',
    summary: 'How to spot a phishing email, and to report it with the Report button rather than delete it.',
    body: markdown(`
A phishing email often hurries you, asks for a password or links somewhere unexpected.

## If you spot one

- **Don't** click its links.
- Report it with the *Report* button, rather than deleting it.
`),
  },
  {
    id: '13',
    title: 'Office Move Announcement',
    type: 'Memo',
    snippet: 'We move to the new office on the first of March.',
    summary: 'The office moves on the 1st of March; pack your desk by the 28th of February.',
    body: markdown(`
We move to the new office on the **1st of March**. Please pack your desk by the 28th of February.
`),
  },
  {
    id: '14',
    title: 'Holiday Opening Hours',
    type: 'Memo',
    snippet: 'When the office and support desk are open over the holidays.',
    summary: 'The office closes from the 24th of December to the 2nd of January; the support desk stays open mornings.',
    body: markdown(`
The office is closed from the 24th of December to the 2nd of January. The support desk stays open from 9 to 12 on working days.
`),
  },
  {
    id: '15',
    title: 'Pension Scheme Update',
    type: 'Memo',
    snippet: 'Changes to employer contributions from April.',
    summary: 'From April, employer pension contributions rise from 5% to 6% of salary.',
    body: markdown(`
From April, our contributions to your pension rise from **5%** to **6%** of your salary. You need do nothing.
`),
  },
  {
    id: '16',
    title: 'Supplier Contract Template',
    type: 'Template',
    snippet: 'The standard terms we offer new suppliers.',
    summary: 'The standard terms for new suppliers: 30-day payment, a year’s term, and data protection clauses.',
    body: markdown(`
Our standard terms: payment within 30 days, a term of one year, and the data protection clauses in the appendix.
`),
  },
  {
    id: '17',
    title: 'Meeting Notes Template',
    type: 'Template',
    snippet: 'Agenda, decisions and actions for team meetings.',
    summary: 'A template for meeting notes: the agenda, the decisions made and the actions with their owners.',
    body: markdown(`
## Agenda

## Decisions

## Actions

Each action has an owner and a date.
`),
  },
  {
    id: '18',
    title: 'Risk Register',
    type: 'Report',
    snippet: 'The top risks to the business and who owns each one.',
    summary: 'The top risks to the business, from supplier failure to cyber attack, each with its owner.',
    body: markdown(`
- Supplier failure: owned by Procurement.
- Cyber attack: owned by IT.
- Losing key people: owned by HR.
`),
  },
  {
    id: '19',
    title: 'Code of Conduct',
    type: 'Policy',
    snippet: 'How we expect everyone to behave at work.',
    summary: 'Treat everyone with respect, act honestly, and speak up when something is wrong.',
    body: markdown(`
Treat everyone with respect, act honestly, and speak up when something is wrong.
`),
  },
  {
    id: '20',
    title: 'Accessibility Statement',
    type: 'Policy',
    snippet: 'How our products meet accessibility standards and how to report a problem.',
    summary: 'Our products aim to meet WCAG 2.2 AA; problems can be reported to the accessibility team.',
    body: markdown(`
Our products aim to meet the [WCAG 2.2](https://www.w3.org/TR/WCAG22/) AA standard. Tell the accessibility team about any problem you find.
`),
  },
]
