/** @type {import('tailwindcss').Config} */
export default {
  // A finger leaves :hover stuck on whatever it last touched, so hover styles
  // are only for devices that can really hover.
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        black: '#0B0B0A',
        paper: '#F4F2EC',
        ink: '#151412',
        mist: '#8F8B82',
        line: '#26251F',
        'line-light': '#DEDBD1',
        accent: '#2E3B2F',
      },
      // The smallest text on the site: labels, buttons, menu, captions.
      fontSize: {
        xs: ['0.8125rem', { lineHeight: '1.125rem' }],
      },
      fontFamily: {
        display: ['"Fraunces"', 'serif'],
        sans: ['"Space Grotesk"', 'sans-serif'],
      },
      letterSpacing: {
        widest: '.18em',
      },
      maxWidth: {
        content: '1440px',
      },
      transitionTimingFunction: {
        witd: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
