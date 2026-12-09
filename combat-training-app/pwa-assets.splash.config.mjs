import { readFile } from 'node:fs/promises'
import { createAppleSplashScreens, defineConfig } from '@vite-pwa/assets-generator/config'

// iOS startup images (iOS has no splash screen from the manifest). Run with `npm run generate:pwa-splash`.
// The app follows the system theme by default (public/theme-bootstrap.js), so there is a light and a dark set.
// iPhones from iPhone 11 and SE (2nd generation) onwards; iPads are left out for now.
const devices = [
  'iPhone 17 Pro Max', 'iPhone 17 Pro', 'iPhone Air', 'iPhone 17',
  'iPhone 16 Pro Max', 'iPhone 16 Pro', 'iPhone 16 Plus', 'iPhone 16', 'iPhone 16e',
  'iPhone 15 Pro Max', 'iPhone 15 Pro', 'iPhone 15 Plus', 'iPhone 15',
  'iPhone 14 Pro Max', 'iPhone 14 Pro', 'iPhone 14 Plus', 'iPhone 14',
  'iPhone 13 Pro Max', 'iPhone 13 Pro', 'iPhone 13', 'iPhone 13 mini',
  'iPhone 12 Pro Max', 'iPhone 12 Pro', 'iPhone 12', 'iPhone 12 mini',
  'iPhone 11 Pro Max', 'iPhone 11 Pro', 'iPhone 11', 'iPhone SE 4.7"',
]

export default defineConfig({
  preset: {
    transparent: { sizes: [] },
    maskable: { sizes: [] },
    apple: { sizes: [] },
    appleSplashScreens: createAppleSplashScreens({
      padding: 0.62,
      resizeOptions: { background: '#F1F1EF', fit: 'contain' },
      darkResizeOptions: { background: '#0B0B0D', fit: 'contain' },
      darkImageResolver: () => readFile('public/splash/brand-mark-on-dark.svg'),
      linkMediaOptions: { log: true, addMediaScreen: true, basePath: '/splash/', xhtml: false },
    }, devices),
  },
  images: ['public/splash/brand-mark-on-light.svg'],
})
