# Gestion-scolaire
Application de gestion scolaire d'école privée

## Déploiement — Cloudflare Pages

Le dépôt est un site statique prêt à l'emploi (aucun build). Le fichier `_headers` configure le cache de la PWA.

1. Créez un compte sur [dash.cloudflare.com](https://dash.cloudflare.com).
2. **Workers & Pages** → **Create** → onglet **Pages** → **Connect to Git** → sélectionnez le dépôt GitHub `Aspcasanova/Gestion-scolaire`.
3. Réglages : Framework preset = *None*, Build command = *(vide)*, Build output directory = `/`, branche de production = `main` → **Save and Deploy**.
4. Le site est en ligne sur `https://<nom-du-projet>.pages.dev`.
5. **Domaine personnalisé** : onglet **Custom domains** → ajoutez `kalanko.com` puis `www.kalanko.com` ; suivez l'assistant pour pointer les serveurs de noms du domaine vers Cloudflare (chez Namecheap : Domain List → Manage → Nameservers → Custom DNS).
6. Le HTTPS est généré automatiquement ; chaque `git push` sur `main` redéploie le site.


