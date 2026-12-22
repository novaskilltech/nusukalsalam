# Nusuk Alsalam — Plateforme Web, Espace Pèlerin & Backoffice

Application Next.js 14 (App Router) + Supabase dédiée à l’agence **Nusuk Alsalam** (45 Avenue Jean Jaurès, 69190 Saint-Fons, France).

## Périmètre fonctionnel
- **Vitrine (FR)** : Hero familial, verset 3:97, forfaits **Omra** (Standard, Premium, Vacances & Fin d’année), forfaits **Hajj** (Sérénité, Privilège), **Séjours Muslim-Friendly** (Dubaï, Oman, Jeddah), **Location de véhicules en Arabie Saoudite** (6 modèles Prestige & Standard), avis clients, et **formulaire de devis / pré-inscription live** connecté au Backoffice et à WhatsApp (`+33 7 58 26 80 44`).
- **Espace Pèlerin (`/dashboard/*`)** : Dépôt sécurisé de documents (whitelist anti-SVG-XSS), badge pèlerin, programme jour par jour, guide des rites, hôtels & rooming, assistance et espace RGPD/DSAR (`/dashboard/privacy`).
- **Backoffice Agence (`/backoffice/*`)** : Gestion des demandes de devis & pré-inscriptions, groupes, vols/hôtels/transferts, manifestes chauffeurs (`/shared/transfer/[token]`), flyers, MFA.
- **Conformité & SEO** : `/legal`, `/cgv`, `/privacy`, `sitemap.xml`, `robots.txt`, JSON-LD `TravelAgency`, OpenGraph + Twitter Card (`1200×630` dans `public/og-image.jpg` et `public/og-image.png`).

---

## Démarrage local

```bash
npm install
cp .env.example .env.local   # Renseigner les clés de votre projet Supabase isolé
npm test                     # Tests unitaires Vitest
npm run build                # Vérification TypeScript + build production
npm run dev                  # Serveur local http://localhost:3000
```

---

## Déploiement sur un environnement Supabase & Vercel 100 % isolé

1. **Créer un nouveau projet Supabase** (région UE recommandée, ex. Francfort) — ne jamais partager la base avec une autre agence.
2. **Initialiser la base & les buckets Storage en une seule opération** : exécuter le script idempotent [`docs/supabase/000_bootstrap_nusuk_alsalam.sql`](docs/supabase/000_bootstrap_nusuk_alsalam.sql) dans le **SQL Editor** de Supabase (crée toutes les tables, index, politiques RLS et les 3 buckets `pelerin-documents` privé, `group-flyers` et `public-flyers` publics).
3. **Configurer les variables d’environnement** (`.env.local` en local, Environment Variables sur Vercel) :
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_SITE_URL=https://nusukalsalam.com`
   - `ADMIN_PASSWORD` (obligatoire — aucun mot de passe par défaut n’est toléré)
   - `ADMIN_AUTH_SECRET` (chaîne aléatoire 64 caractères)

---

## Checklist Gate Release (obligatoire avant mise en production)
- [ ] Compléter les mentions **`[À COMPLÉTER PAR LE CLIENT]`** dans `src/lib/config/brand.ts` / `/legal` / `/cgv` :
  - Forme juridique et capital social
  - Numéro SIRET / RCS Lyon
  - Numéro d’immatriculation Atout France (`IM...`)
  - Numéro de police d’assurance RCP (SwissLife / Hiscox)
  - Directeur de la publication & adhésion Médiateur du Tourisme (MTV)
- [ ] Finaliser la **DPIA (AIPD)** RGPD (traitement pièces d’identité + contexte religieux Art. 9) avant ouverture des dépôts passeports en production.
- [ ] Vérifier en HTTP 200 la page d’accueil, `/legal`, `/cgv`, `/privacy`, `/og-image.jpg` et `/og-image.png` après déploiement.
