import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'BookVault',
    short_name: 'BookVault',
    description: 'Your home library, Instagram-style.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F2F1EE',
    theme_color: '#F2F1EE',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }],
  };
}
