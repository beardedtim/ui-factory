import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

// Atlas's look, app-wide: Chakra's default system, dark (the page sets the `dark` class on <html>), in the system's own
// sans-serif, with thin quiet scrollbars. The app and Storybook both use it, so stories look as the app does.
const atlas = defineConfig({
  globalCss: {
    html: { colorScheme: 'dark' },
    body: { bg: '#07070b', color: 'fg' },
    '*': { scrollbarWidth: 'thin', scrollbarColor: 'rgba(255, 255, 255, 0.14) transparent' },
  },
  theme: {
    tokens: {
      fonts: {
        body: { value: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
        heading: { value: '"Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
      },
    },
  },
})

export const atlasSystem = createSystem(defaultConfig, atlas)
