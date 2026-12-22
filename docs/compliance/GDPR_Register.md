# Registre des Activités de Traitement (RGPD) — Nusuk Alsalam

**Version :** 1.0 (Clone isolé Nusuk Alsalam)
**DPO Référent :** NOVA-DPO
**Responsable de traitement :** Nusuk Alsalam — 45 Avenue Jean Jaurès, 69190 Saint-Fons, France (`contact@nusukalsalam.com`)

## 1. Décision DPO — Analyse d'Impact (DPIA)
- **DPIA requise : OUI (avant mise en production avec dépôt de pièces d'identité).**
- **Justification :** Le traitement associe des copies de pièces d'identité (passeports/visas) et un contexte de pèlerinage religieux susceptible d'entrer dans le champ des données sensibles (Article 9 du RGPD).

## 2. Finalités & Bases Légales
| Traitement | Données | Base légale | Conservation |
| :--- | :--- | :--- | :--- |
| **Devis & Pré-inscription** | Nom, prénom, téléphone, e-mail, souhaits | Mesures précontractuelles (Art. 6.1.b) | 12 mois |
| **Dossier Pèlerin & Visas** | Passeport, visa, vol, chambre, hôtel | Exécution du contrat + Art. 9.2.a / obligation légale visa | Purge documents post-retour ; dossier 5 ans |
| **Sécurité & Transferts** | Manifeste chauffeur limité (nom, vol) | Exécution du contrat | Durée du séjour |
| **Backoffice & MFA** | Logs d'accès, rôle admin | Intérêt légitime (sécurité SI) | 1 an |

## 3. Mesures de Sécurité
- Instance Supabase 100 % isolée pour Nusuk Alsalam (aucun partage de base ou de bucket avec une autre agence).
- Whitelist stricte des fichiers uploadés (anti-SVG-XSS).
- Authentification Backoffice protégée par variable d'environnement `ADMIN_PASSWORD`, anti-bruteforce IP et MFA.
- Exercice des droits DSAR (export JSON & suppression) disponible dans `/dashboard/privacy` et via `contact@nusukalsalam.com`.
