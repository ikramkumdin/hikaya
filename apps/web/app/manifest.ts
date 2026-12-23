import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Hikaya: every journey has a story',
    short_name: 'Hikaya',
    description: 'Write about your trips, add photos, choose a book design and keep it as a print-ready PDF.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#F8F3E9',
    theme_color: '#F8F3E9',
    icons: [
      { src: '/icons/icon-192.png?v=2', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png?v=2', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
