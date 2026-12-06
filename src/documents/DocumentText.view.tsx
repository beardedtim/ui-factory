import { Box, defineStyle } from '@chakra-ui/react'
import { Markdown } from '@tiptap/markdown'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import type { DocumentBody } from './document.logic'

// A document's whole text, formatted and read-only, in its format.
export function DocumentText({ body }: { body: DocumentBody }) {
  switch (body.format) {
    case 'markdown':
      return <MarkdownText text={body.text} />
  }
}

// Markdown, read by TipTap: headings, paragraphs, lists, bold, italics and links, each link opening in a new tab.
function MarkdownText({ text }: { text: string }) {
  const editor = useEditor(
    {
      extensions: [StarterKit, Markdown],
      content: text,
      contentType: 'markdown',
      editable: false,
      // TipTap draws nothing on the server: the text shows once the page runs in the browser.
      immediatelyRender: false,
    },
    [text],
  )
  return (
    <Box css={richText}>
      <EditorContent editor={editor} />
    </Box>
  )
}

// How Chakra's rich text editor (its `rich-text-editor` composition) formats TipTap's text, kept to what a document
// shows, without the editor's border and padding, and with smaller headings.
const richText = defineStyle({
  lineHeight: '1.75',
  color: 'fg.muted',
  '& .ProseMirror': {
    outline: 'none',
    '& > * + *': { marginTop: '1em' },
    // A document's headings sit below its title, which the panel shows above the text.
    '& h1': { fontSize: '1.5em', lineHeight: '1.3em' },
    '& h2': { fontSize: '1.25em', lineHeight: '1.4em' },
    '& h3, h4, h5, h6': { fontSize: '1.1em', lineHeight: '1.5em' },
    '& h1, h2, h3, h4, h5, h6': { color: 'fg', fontWeight: '600' },
    '& ul': { paddingInlineStart: '1.25rem', listStyleType: 'disc' },
    '& ol': { paddingInlineStart: '1.25rem', listStyleType: 'decimal' },
    '& ul ul': { listStyleType: 'circle' },
    '& ul ul ul': { listStyleType: 'square' },
    '& a': { color: 'purple.300', textDecoration: 'underline', textUnderlineOffset: '3px' },
    '& em': { fontStyle: 'italic' },
    '& strong': { fontWeight: 'bold' },
  },
})
