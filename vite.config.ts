import { defineConfig } from 'vite';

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
});
