# Decision Log — Nusuk Alsalam

| ID | Date | Décision | Justification |
| :--- | :--- | :--- | :--- |
| D1 | 2026-12-15 | Clone isolé depuis `mon-omra` v1.41.2 | Zéro partage de code/données/secrets avec une autre agence. |
| D2 | 2026-12-15 | Langue FR uniquement (Lot 1) | Focus MVP sur la vitrine, l’espace pèlerin et le backoffice en français. |
| D3 | 2026-12-15 | Devis & pré-inscription sans paiement en ligne | Aucune manipulation de données carte sur le site ; règlement en agence/virement après devis. |
| D4 | 2026-12-15 | Suppression totale des mots de passe/secrets en dur | Auth Backoffice exclusivement via `ADMIN_PASSWORD` et `ADMIN_AUTH_SECRET`, cookie `nusuk_admin_session`. |
| D5 | 2026-12-15 | Charte quiet-luxury Nusuk Alsalam | Midnight `#1a1f2e`, Gold `#d7b56d`, Ivory `#f7f3eb`, polices `Italiana`, `Lato`, `Amiri`, OG `1200×630`. |
| D6 | 2026-12-15 | Mentions légales & CGV avec placeholders client | Blocs `[À COMPLÉTER PAR LE CLIENT]` obligatoires avant mise en production (Gate Release). |
| D7 | 2026-12-22 | Bootstrap Supabase dédié (`eu-west-1`, Postgres 17) | 22 tables avec RLS activé + 3 buckets Storage (`docs/supabase/000_bootstrap_nusuk_alsalam.sql`). |
