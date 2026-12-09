import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// App icons and the favicon from the approved "CT" mark. Run with `npm run generate:pwa-icons`.
// Maskable and Apple icons get the app background, so the mark never sits on white.
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.3, resizeOptions: { background: '#0B0B0D' } },
    apple: { ...minimal2023Preset.apple, padding: 0.18, resizeOptions: { background: '#0B0B0D' } },
  },
  images: ['public/icons/brand-mark.svg'],
})
