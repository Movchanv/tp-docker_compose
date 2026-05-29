# TP Docker & Compose — API Notes

Application **Client → API (Node.js) → PostgreSQL**, orchestrée avec Docker Compose.

- **API** : stateless (remplaçable sans perte de données métier)
- **DB** : stateful (données persistées via un volume Docker)

Les réponses aux questions théoriques du TP sont dans [`REPORT.md`](./REPORT.md).

---

## Prérequis

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / macOS) ou Docker Engine (Linux)
- Docker Compose v2 (inclus avec Docker Desktop)

Vérifications :

```bash
docker --version
docker compose version
docker run --rm hello-world
```

Extensions VS Code recommandées (optionnel) : **Docker**, **YAML**, **Thunder Client**.

---

## Structure du projet

```
.
├── api/
│   ├── Dockerfile
│   ├── package.json
│   └── src/index.js          # Serveur HTTP + connexion PostgreSQL
├── db/init/
│   └── 01-schema.sql         # Création de la table notes (1er démarrage)
├── docker-compose.yml
├── .env.example              # Modèle de configuration (à copier)
├── .env                      # Config locale (non versionné)
├── REPORT.md                 # Questions / réponses du TP
└── README.md
```

---

## Installation et lancement

### 1. Cloner le dépôt

```bash
git clone <url-du-repo>
cd tp-docker_compose
```

### 2. Configurer l'environnement

```bash
cp .env.example .env
```

Éditer `.env` si besoin (port API, identifiants DB). Valeurs par défaut :

| Variable      | Description                          | Exemple   |
|---------------|--------------------------------------|-----------|
| `API_PORT`    | Port exposé sur la machine hôte      | `3000`    |
| `DB_HOST`     | Hôte PostgreSQL (nom du service)     | `db`      |
| `DB_PORT`     | Port PostgreSQL                      | `5432`    |
| `DB_USER`     | Utilisateur PostgreSQL               | `user`    |
| `DB_PASSWORD` | Mot de passe PostgreSQL              | `changeme`|
| `DB_NAME`     | Nom de la base                       | `appdb`   |

> Ne jamais committer le fichier `.env` (déjà ignoré par `.gitignore`).

### 3. Démarrer l'application

```bash
docker compose up --build
```

En arrière-plan :

```bash
docker compose up --build -d
```

### 4. Vérifier que tout tourne

```bash
docker compose ps
```

Résultat attendu : `api` **Up**, `db` **Up (healthy)**.

---

## Utilisation de l'API

Base URL : `http://localhost:3000` (ou le port défini par `API_PORT`).

| Méthode | Route     | Description              | Réponse attendue   |
|---------|-----------|--------------------------|--------------------|
| `GET`   | `/health` | Santé de l'API           | `ok` (texte brut)  |
| `GET`   | `/notes`  | Liste toutes les notes   | JSON (tableau)     |
| `POST`  | `/notes`  | Crée une note            | JSON (objet créé)  |

### Exemples (PowerShell)

```powershell
# Healthcheck
Invoke-WebRequest http://localhost:3000/health -UseBasicParsing

# Créer une note
Invoke-WebRequest http://localhost:3000/notes `
  -Method POST `
  -Body '{"title":"Ma note","content":"Contenu de test"}' `
  -ContentType "application/json" `
  -UseBasicParsing

# Lister les notes
(Invoke-WebRequest http://localhost:3000/notes -UseBasicParsing).Content
```

### Exemples (curl / Git Bash / Linux / macOS)

```bash
curl http://localhost:3000/health

curl -X POST http://localhost:3000/notes \
  -H "Content-Type: application/json" \
  -d '{"title":"Ma note","content":"Contenu de test"}'

curl http://localhost:3000/notes
```

---

## Manipulations du TP

### Étape 6 — Persistance des données (API remplaçable)

1. Créer une note via l'API (voir exemples ci-dessus).
2. Vérifier en base :

   ```bash
   docker compose exec db psql -U user -d appdb -c "SELECT * FROM notes;"
   ```

3. Supprimer uniquement le container API :

   ```bash
   docker compose rm -sf api
   docker compose up -d api
   ```

4. Relister les notes : les données doivent **toujours être présentes**.

### Étape 6 — Observation sans volume (optionnel)

Pour comprendre la perte de données **sans** volume persistant, il faudrait retirer le volume du `docker-compose.yml` puis :

```bash
docker compose down
docker compose up --build
```

Avec notre configuration actuelle (volume `postgres_data`), un simple `docker compose down` **conserve** les données.

### Suppression complète des données

```bash
docker compose down -v
```

⚠️ Supprime le volume PostgreSQL et **toutes** les notes.

---

## Commandes Docker Compose utiles

| Action                         | Commande                              |
|--------------------------------|---------------------------------------|
| Démarrer                       | `docker compose up --build`           |
| Démarrer en arrière-plan       | `docker compose up --build -d`        |
| Arrêter                        | `docker compose down`                 |
| Arrêter + supprimer les volumes| `docker compose down -v`              |
| État des services              | `docker compose ps`                   |
| Reconstruire l'image API       | `docker compose build api`            |
| Shell dans l'API               | `docker compose exec api sh`          |
| Client PostgreSQL              | `docker compose exec db psql -U user -d appdb` |

Dans `psql` :

```sql
\dt
SELECT * FROM notes;
\q
```

---

## Logs — commandes à exécuter

Les logs permettent de diagnostiquer les démarrages, erreurs de connexion DB et requêtes HTTP.

### Voir les logs en direct (tous les services)

```bash
docker compose logs -f
```

### Logs d'un service précis

```bash
# API uniquement
docker compose logs -f api

# Base de données uniquement
docker compose logs -f db
```

### Dernières lignes (sans suivre en continu)

```bash
# 50 dernières lignes de l'API
docker compose logs --tail 50 api

# 100 dernières lignes de la DB
docker compose logs --tail 100 db
```

### Logs avec horodatage

```bash
docker compose logs -f -t api
```

### Logs depuis un moment donné

```bash
# Depuis les 10 dernières minutes
docker compose logs --since 10m api

# Depuis une date/heure
docker compose logs --since 2026-05-29T08:00:00 db
```

### Logs d'un container arrêté

```bash
docker compose ps -a
docker compose logs api
```

### Logs via Docker (par ID ou nom de container)

```bash
# Lister les containers
docker ps

# Logs d'un container par son nom
docker logs tp-docker_compose-api-1
docker logs -f --tail 100 tp-docker_compose-db-1
```

> Le suffixe `-1` peut varier (`api-1`, `db-1`). Utiliser `docker compose ps` pour le nom exact.

### Consommation CPU / RAM (optionnel)

```bash
docker stats
```

---

## Développement local (sans Docker)

Utile pour modifier le code avant rebuild :

```bash
cd api
npm install
# PostgreSQL doit être accessible avec les mêmes variables que dans .env
# (DB_HOST=localhost si Postgres tourne en local)
npm run dev
```

En production du TP, l'usage prévu reste **`docker compose up --build`**.

---

## Dépannage

| Problème | Piste de résolution |
|----------|---------------------|
| Port 3000 déjà utilisé | Changer `API_PORT` dans `.env`, puis `docker compose up --build` |
| API ne démarre pas | `docker compose logs api` — souvent DB pas prête ou `.env` manquant |
| `Variable d'environnement manquante` | Vérifier que `.env` existe et contient `DB_HOST`, `DB_USER`, etc. |
| Table `notes` vide après `down -v` | Normal : le volume a été supprimé, recréer des notes via l'API |
| Connexion refusée à la DB depuis l'API | Vérifier `DB_HOST=db` (pas `localhost`) dans `.env` |

---

## Documentation complémentaire

- [`tp.md`](./tp.md) — énoncé du travail pratique
- [`REPORT.md`](./REPORT.md) — réponses aux questions de réflexion
- [`grille_evaluation.md`](./grille_evaluation.md) — critères de rendu

---

## Auteurs

Travail pratique Docker & Compose — binôme à compléter.
