# DIGIY HOLDING — AUTH56 CONVERGENCE W12

**Statut : candidat de convergence — non fusionné, non publié.**  
**Branche :** `auth56-convergence-w12`  
**Base :** `main` @ `bd042b643624448efe046c18d7bae39f20d21a4b`  
**Règle :** aucune modification du VPS industriel, de Supabase CORE ou des fonctions Edge actives pendant cette phase.

## 1. Constat vérifié

### GitHub — `BEAUVILLE/admin-digiy`
- `index.html` charge `admin-cockpit-v2.js` et `admin-registers.js`.
- Le cockpit utilise encore `localStorage` pour `digiy_admin_jwt`, `digiy_admin_exp`, `digiy_admin_role` et `digiy_admin_label`.
- Le login appelle `POST /api/admin/login`.
- Le contrôle de session appelle `GET /api/admin/check`.
- Les appels métier adhésion et bonne affaire transmettent le Bearer historique.
- Les composants d'inscription/répertoires lisent eux aussi le token depuis `localStorage`.

### VPS — backend industriel observé
- Service `digiy-admin.service` actif lors du dernier témoin fourni.
- Source industrielle observée : `/opt/digiy-admin-backend/digiy_admin_backend.ts`.
- Empreinte observée : `7a273e1ad128926b007d95b74b0f9af3a9705140cfab9ff1d2297192d447d734`.
- Le routeur industriel sert encore les routes historiques login/check/logout et les RPC.
- Le candidat W11 possède `requireDoubleSession` et `POST /api/auth56/check`, mais le flux login/check/logout et les routes RPC ne sont pas tous convertis au double contrôle.

### Supabase — distinction impérative
- Le projet CORE interrogé contient `digiy_admin_login_for_user_v2` et `digiy_admin_session_role_v2`.
- La définition actuellement interrogée de `digiy_admin_login_for_user_v2` génère un token brut stocké dans `digiy_admin_tokens.token`.
- La définition actuellement interrogée de `digiy_admin_session_role_v2` compare le token brut directement.
- Le SQL candidat W11-AE, lui, stocke le SHA-256 du token et compare le hash.
- **Ces deux contrats sont incompatibles.** Ne pas déployer le code W11 tel quel contre la définition CORE observée. Il faut choisir et prouver un contrat unique dans le laboratoire isolé, puis seulement proposer une migration.

### Edge Functions actives
- `digiy-adhesion-cockpit` (version 13) et `digiy-bonne-affaire-cockpit` (version 7) valident encore le Bearer via `https://admin.digiylyfe.com/api/admin/check`.
- Elles doivent adopter le nouveau contrat seulement après stabilisation et tests du backend; aucun déploiement Edge dans W12 sans validation séparée.

## 2. Contrat cible à établir

Le principe cible est une double preuve indépendante :
1. **Identité Supabase Auth** : access token d'un utilisateur authentifié, non anonyme, confirmé.
2. **Session PIN DIGIY** : jeton opaque de session PIN, transmis dans `X-DIGIY-Session`, lié au même `user_id`, à un PIN actif, à un grant actif et à un rôle autorisé.

Le backend doit vérifier les deux clés à chaque requête protégée. L'identifiant Supabase Auth et l'identifiant de la session PIN doivent correspondre exactement. Le rôle doit être relu côté serveur/SQL, jamais accepté depuis le navigateur.

Le flux d'obtention du jeton Supabase Auth avant le PIN reste à préciser à partir du mécanisme d'accès humain déjà retenu (Magic Link/OTP ou session Auth existante). Ne pas inventer ni réintroduire un login parallèle.

## 3. Travaux W12 — ordre obligatoire

1. **W12-A — Contrat canonique** : confronter le SQL CORE réellement déployé, le SQL candidat W11-AE, les adaptateurs AUTH-15 v1.1/v1.2 et les tests. Choisir un seul format de stockage/présentation du token.
2. **W12-B — Login** : définir le passage de l'identité Auth existante au RPC PIN; aucune nouvelle porte d'accès indépendante.
3. **W12-C — Backend candidat** : convertir login/check/logout et chaque route protégée vers le double contrôle; supprimer les dépendances à `activeSessions`/JWT en mémoire dans le candidat uniquement.
4. **W12-D — Frontend candidat** : remplacer les clés locales historiques et les appels API; transporter le Bearer Auth et `X-DIGIY-Session`; ne jamais stocker le PIN en clair; ne jamais faire confiance au rôle local.
5. **W12-E — Edge candidate** : adapter les contrôles d'adhésion et bonne affaire au backend double clé, sans déployer les fonctions actives.
6. **W12-F — Recette intégrale** : tests négatifs et positifs du login, check, logout, RPC, adhésion, bonne affaire, expiration, révocation, origine/CORS, absence de clés, identité discordante et rôle modifié.

## 4. Critères de recette bloquants

- Bearer absent, invalide, anonyme ou non confirmé : refus 401.
- `X-DIGIY-Session` absent, mal formé, expiré, révoqué ou inconnu : refus 401.
- Deux identités différentes : refus 401.
- PIN invalide : refus générique; limitation des tentatives et verrouillage démontrés.
- Session PIN unique par utilisateur et révocation cohérente avec le contrat SQL retenu.
- Rôle relu et confirmé côté serveur; aucune élévation via localStorage/body.
- CORS limité aux origines officielles; méthodes et headers strictement nécessaires.
- Aucun secret, PIN ou jeton brut dans les journaux.
- Les routes métier restent protégées après migration.
- Non-régression démontrée pour les opérations métier autorisées.

## 5. Barrières de sécurité

- Lecture seule des environnements industriels pendant W12.
- Tests SQL dans le PostgreSQL de laboratoire isolé existant; aucun branchement Supabase facturable n'est créé dans cette phase.
- Candidat frontend/backend/Edge versionné séparément.
- Pas de fusion sur `main`, pas de déploiement VPS, pas de migration CORE, pas de déploiement Edge.
- Toute intervention industrielle nécessitera un PV de recette vert, un plan de retour arrière, puis un GO explicite distinct du fondateur.

## 6. Point de vigilance découvert

Le rapport initial de convergence ne doit pas présenter le SQL W11 hashé comme étant déjà le SQL CORE actif : la définition interrogée en CORE compare actuellement le token brut. Ce point est le premier verrou W12-A.

**Verdict initial :** convergence techniquement préparée; intégration réelle non acquise. Le GO W12 autorise uniquement la construction et la recette isolée du candidat.
