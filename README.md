# zap

Des outils du quotidien pour tes PDF, images et données, qui tournent entièrement dans ton navigateur. Aucun fichier n'est envoyé à un serveur : le serveur ne livre que le site.

> Projet en cours de construction : le socle est en place, les premiers outils arrivent.

## Stack

- [Vite](https://vite.dev), [React](https://react.dev) et TypeScript en mode strict
- Tests : [Vitest](https://vitest.dev) (unitaires, couverture minimale de 90 % sur les moteurs) et [Playwright](https://playwright.dev) (bout en bout)
- Qualité : ESLint (dont les règles d'accessibilité `jsx-a11y`), Prettier, Husky, commits au format [Conventional Commits](https://www.conventionalcommits.org)
- Production : image Docker multi-étapes, servie par [Caddy](https://caddyserver.com) en utilisateur non root

## Architecture

```
src/
  engines/   logique métier pure (PDF, images, données…), sans React ni DOM, testée en priorité
  tools/     un dossier par outil : sa configuration et son interface
  ui/        composants d'interface partagés
  app/       coquille de l'application (navigation, mise en page)
  workers/   Web Workers pour les traitements lourds
  styles/    jetons de design et styles globaux
tests/e2e/   parcours de bout en bout
```

Les moteurs ne dépendent jamais des couches d'interface (règle vérifiée par ESLint).

## Lancer le projet

Prérequis : Node.js 26 ou plus récent.

```bash
npm install
npm run dev          # serveur de développement
npm test             # tests unitaires
npm run test:coverage
npx playwright install   # une seule fois, télécharge les navigateurs de test
npm run test:e2e     # tests de bout en bout
npm run lint         # rapide : ne relit que les fichiers modifiés (cache)
npm run lint:full    # tout relire, avant une version ou après un changement de type partagé
npm run build        # site statique dans dist/
```

## Déploiement

L'image Docker construit le site puis le sert avec Caddy sur le port 80. Elle est prévue pour tourner derrière un proxy qui gère le HTTPS (Coolify dans notre cas). Les en-têtes de sécurité, dont la Content Security Policy, sont définis dans le [`Caddyfile`](Caddyfile).

```bash
docker build -t zap .
docker run --rm -p 8080:80 zap
```

## Licence

[MIT](LICENSE), sauf les listes de mots des phrases de passe, qui gardent la licence de leur source (CC BY 4.0 et CC BY-SA 4.0) : voir [`src/engines/random/wordlists/LICENSE-wordlists.md`](src/engines/random/wordlists/LICENSE-wordlists.md).
