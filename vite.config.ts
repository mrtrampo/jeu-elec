import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' : le build fonctionne aussi bien à la racine que dans un sous-dossier
// (serveur de l'école, clé USB, ouverture locale).
export default defineConfig({
  base: './',
  server: {
    // Écoute sur toutes les interfaces IPv4 (LAN, tailnet 100.x, wg0) ; jamais
    // « true » (lierais aussi ::, qui exposerait le code sur l'IPv6 globale).
    host: '0.0.0.0',
    // Accès depuis un poste distant via Tailscale (MagicDNS) : par défaut Vite
    // refuse les requêtes dont l'en-tête Host n'est pas localhost ou une IP (403).
    allowedHosts: ['.tail17add7.ts.net'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          // Three.js est lourd et change rarement : chunk séparé, mis en cache
          // par le navigateur entre les versions.
          three: ['three'],
          // Le solveur DC et la logique de jeu pure sont partagés.
          game: ['./src/game/solver.ts', './src/game/graph.ts', './src/game/validate.ts'],
        },
      },
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'robots.txt'],
      manifest: {
        name: 'Jeu Élec — La boîte noire de l’électricité',
        short_name: 'Jeu Élec',
        description:
          'Jeu pédagogique : expérimenter une boîte noire 3D et tracer le schéma électrique normalisé.',
        lang: 'fr',
        theme_color: '#1a1a2e',
        background_color: '#1a1a2e',
        display: 'standalone',
        orientation: 'any',
        scope: './',
        start_url: './',
        icons: [
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        // Le jeu est 100 % statique : on précache tout le build.
        globPatterns: ['**/*.{js,css,html,svg,json,woff2}'],
        // Les niveaux sont importés statiquement dans le bundle ; pas de
        // runtime caching nécessaire.
        navigateFallback: 'index.html',
        // Force la mise à jour immédiate du service worker : sans ces
        // options, une nouvelle version attend que tous les onglets soient
        // fermés avant d'être activée, ce qui peut servir une ancienne
        // version indéfiniment sur mobile.
        skipWaiting: true,
        clientsClaim: true,
      },
      devOptions: {
        // Activer le service worker en dev pour tester le hors-ligne.
        enabled: false,
      },
    }),
  ],
});
