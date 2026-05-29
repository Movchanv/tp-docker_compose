# Rapport — TP Docker & Compose

---

## Étape 2 — Dockeriser l’API

### Pourquoi séparer l’installation des dépendances et la copie du code ?

Docker construit l’image **couche par couche**. Chaque instruction du `Dockerfile` (`COPY`, `RUN`, etc.) crée une couche mise en cache.

Si on copie tout le code **avant** `npm install`, la moindre modification d’un fichier source invalide le cache et force une réinstallation complète des dépendances à chaque build.

En copiant d’abord uniquement `package.json` (et `package-lock.json`), puis en lançant `npm install`, puis en copiant le reste du code :

- tant que les dépendances ne changent pas, la couche `npm install` est **réutilisée** ;
- seules les couches suivantes sont reconstruites quand le code évolue.

Résultat : des builds plus rapides en développement et un workflow plus efficace en CI/CD.

---

## Étape 4 — Configuration via variables d’environnement

### Pourquoi l’image Docker doit rester la même entre dev et prod ?

L’image Docker est un **artefact immuable** : elle embarque le code et les dépendances de l’application, pas la configuration d’un environnement particulier.

Garder la **même image** entre dev, staging et prod permet de :

- tester exactement ce qui sera déployé (« build once, run anywhere ») ;
- éviter les bugs du type « ça marche en dev mais pas en prod » dus à des différences de build ;
- simplifier le déploiement : on change les variables d’environnement (hôte DB, mots de passe, ports), pas l’image.

La configuration (URLs, secrets, ports) est injectée **au runtime** via `environment`, fichiers `.env` ou orchestrateurs — pas gravée dans l’image.

### Pourquoi l’API se connecte à `db` et pas à `localhost` ?

Dans Docker Compose, chaque service tourne dans son **propre container**, avec sa propre pile réseau.

- `localhost` (ou `127.0.0.1`) désigne **le container courant** — ici celui de l’API. Ce n’est pas la machine hôte ni le container PostgreSQL.
- Compose crée un **réseau interne** et attribue un **nom DNS** à chaque service (`db`, `api`, etc.). L’API peut joindre PostgreSQL via le hostname `db` sur le port 5432.

Sur la machine hôte, on accède à l’API via `localhost:3000` grâce au mapping de ports ; **entre containers**, on utilise les noms de services Compose.

---

## Étape 5 — Base de données PostgreSQL

### Pourquoi la table `notes` n’existe plus au re-launch (après un `docker compose down`) ?

Sans **volume persistant**, les données PostgreSQL sont stockées dans le **filesystem du container** (`/var/lib/postgresql/data`). Ce filesystem est **éphémère** : il disparaît quand le container est supprimé.

`docker compose down` arrête et supprime les containers (et le réseau créé par Compose). Au prochain `docker compose up`, PostgreSQL repart avec un **disque vide** : la base est réinitialisée, les scripts `docker-entrypoint-initdb.d` ne s’exécutent qu’au **premier** démarrage d’un volume vierge.

C’est le comportement attendu **sans volume** : on observe pourquoi la persistance est nécessaire à l’étape 6.

---

## Étape 6 — Persister les données avec un volume

### Pourquoi ne met-on pas les données directement dans le container ?

Un container est conçu pour être **jetable** et **remplaçable** : mise à jour d’image, crash, scaling, redéploiement. Tout ce qui est écrit dans son filesystem interne peut être **perdu** à sa suppression.

Les données métier (notes, utilisateurs, etc.) doivent survivre au cycle de vie des containers. Un **volume Docker** (ou un bind mount) stocke les données **en dehors** du filesystem du container, sur l’hôte ou un driver de stockage dédié. On peut recréer ou mettre à jour l’API (ou même la DB) sans perdre les données, tant qu’on ne supprime pas le volume (`docker compose down -v`).

### Quel composant est stateful ? Lequel est stateless ?

| Composant | Rôle | Stateful / Stateless |
|-----------|------|----------------------|
| **API** (`api`) | Traite les requêtes HTTP, ne conserve pas de session ni de données locales durables | **Stateless** — on peut la supprimer, la recréer ou en lancer plusieurs instances sans perdre de données métier |
| **Base de données** (`db`) | Stocke les données (table `notes`, etc.) | **Stateful** — elle dépend du volume pour garder les données entre les redémarrages |

Dans notre stack : l’API lit/écrit dans PostgreSQL ; la **mémoire durable** est dans la DB + son volume, pas dans le container API.

---

## Étape 7 — Fichier `.env`

### Pourquoi les secrets ne doivent-ils pas être dans le code ni dans le dépôt Git ?

**Dans le code** : les mots de passe et clés seraient visibles par toute personne ayant accès au sources, figés dans l’historique Git, et identiques pour tous les environnements. Une fuite du dépôt = fuite des secrets.

**Dans le dépôt Git** : l’historique conserve les fichiers même après suppression ; un `.env` commité par erreur reste exploitable. Les dépôts sont souvent clonés, forkés ou rendus publics.

**Bonnes pratiques** :

- secrets et config sensibles dans `.env` (local) ou un gestionnaire de secrets (prod) ;
- `.env` listé dans `.gitignore` ;
- `.env.example` versionné **sans** valeurs réelles, pour documenter les variables attendues.

Chaque environnement (dev, prod) injecte ses propres valeurs au runtime, sans reconstruire l’image ni exposer les secrets dans le code source.
