/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    // Otimização via CDN de imagem (Vercel): capas grandes do R2 (~1,2 MB)
    // passam a WebP pequeno no tamanho exato de cada card.
    unoptimized: false,
    remotePatterns: [
      { protocol: 'https', hostname: 'pub-f5299c4647c84d11997071186d406b93.r2.dev' },
    ],
    minimumCacheTTL: 2678400,
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
    ] }]
  },
}

export default nextConfig
