# agentic-pilot

[English](README.md) · **Français** · [Site web](https://pilot.arfy.ca) · [v0.25.1](CHANGELOG.md)

Une méthode de développement pour agents de code IA, qui livre une version d'une app mobile ou d'un site comme le ferait une petite équipe produit : une session **pilote** planifie et fusionne, des sessions **chantiers** construisent en parallèle, chacune comme un agent spécialisé dans son propre worktree git, les **maquettes sont validées sur un aperçu animé** avant toute ligne de code, **un second agent relit chaque pull request** (Codex par défaut) jusqu'à un avis favorable, et une **recette** prouve le build avant qu'il n'arrive chez les utilisateurs.

Vous restez le responsable produit. Vous tranchez les questions produit, faites les clics d'autorisation que vous seul pouvez faire à l'écran et approuvez les étapes irréversibles ; les agents décident de tout le technique entre eux et vous tiennent au courant sans que vous ayez à demander.

Elle tourne dans **Claude Code, Codex, Grok Build, GitHub Copilot CLI, Antigravity CLI de Google (Gemini 4 Neon), OpenCode, Hermes et OpenClaw**, avec les mêmes commandes et les mêmes fichiers dans votre dépôt. Les skills sont de simples fichiers `SKILL.md` au format ouvert [Agent Skills](https://agentskills.io). Ce qui change d'un agent à l'autre est dans [Votre agent](#votre-agent).

> Fonctionne avec n'importe quelle stack (React Native / Expo, iOS et Android natifs, Flutter, apps web, sites statiques). Ce qui est propre à votre projet tient dans un seul fichier de votre dépôt, `docs/pilot/PROJECT.md`.

## Pourquoi

Demander à une seule session d'IA de « faire la version 1.4 » ne tient pas longtemps : le contexte sature, les décisions se perdent dans les descriptions de PR, les relectures sautent et « ça devrait marcher » remplace la preuve. pilot est ce qui reste après avoir livré plusieurs apps mobiles en production avec Claude Code, en payant chaque erreur une fois.

### Sur quoi c'est basé

Nous ne sommes pas partis d'une page blanche. pilot met en pratique ce que partagent publiquement des ingénieurs qui construisent ces agents, et y ajoute ce que nos propres versions nous ont appris.

| Qui | Ce qu'ils partagent | Ce que pilot en fait |
|---|---|---|
| **Anthropic**, le créateur de Claude Code | [Donner à l'agent un moyen de vérifier son travail](https://x.com/bcherny/status/2135821789733499201), [dire le résultat voulu, pas chaque étape](https://x.com/bcherny/status/2135821793848156191), [dire à quoi ressemble « réglé » et jusqu'où aller](https://code.claude.com/docs/en/best-practices), [écrire ses modèles de menace](https://x.com/bcherny/status/2135821797371326959) | Une recette de vérification par projet, des consignes qui donnent le résultat et la preuve, une demande résumée avant d'être construite, un `SECURITY.md` |
| **OpenAI**, deux personnes sur la façon de mieux utiliser Codex | [Garder le fichier de consignes court](https://x.com/ericlim/status/2131515954270236760), [apprendre des anciennes pull requests](https://x.com/jxnlco/status/2131467510889447474) | `maintain` allège les consignes, le cadrage commence par les anciens correctifs des mêmes fichiers |
| **SpaceXSI**, des personnes qui travaillent sur Grok | [Une preuve se relit mieux qu'une pull request](https://x.com/poteto/status/2109436202554372476), [comment Grok pour Android a été construit](https://grok.com/news/how-we-built-grok-android) | Une preuve dans chaque pull request, un module de référence, le contrôle le plus strict qui convient |
| **Open source** | [gstack](https://github.com/garrytan/gstack), [impeccable](https://github.com/pbakaus/impeccable), [un essai d'Armin Ronacher](https://lucumr.pocoo.org/2026/9/7/astra-why/) | Les questions produit avant le code, la qualité du design, un budget de temps par ticket |
| **Nos propres versions** | [`lessons.md`](plugins/pilot/reference/lessons.md) | Des règles qui viennent chacune d'un incident réel, le nôtre ou celui d'une autre équipe quand la règle le dit |

Ce sont des résumés, pas des citations. pilot est un projet indépendant, et aucune de ces personnes ni de ces entreprises ne le cautionne. Les sources sur la sécurité sont dans [`security.md`](plugins/pilot/reference/security.md).

## Démarrer

Deux commandes : `setup` une fois par projet, puis `start` à chaque version. Elles sont écrites ci-dessous comme dans Claude Code ; dans un autre agent, seul le préfixe change :

| Claude Code, Grok Build, Copilot, Antigravity | Codex | OpenCode, Hermes, OpenClaw |
|---|---|---|
| `/pilot:start 1.6.1` | `$pilot:start 1.6.1` | `/pilot start 1.6.1` |

### 1. Une fois sur votre ordinateur

Il vous faut [GitHub CLI](https://cli.github.com) connecté (`gh auth login`), Node.js 22.22 ou plus, votre agent et un relecteur : [Codex CLI](https://github.com/openai/codex) connecté, ou un autre ([Votre agent](#votre-agent)). Installez ensuite pilot dans votre agent.

**Claude Code**, dans une session :

```
/plugin marketplace add arfy-studio/agentic-pilot
/plugin install pilot@agentic-pilot
```

Pour mettre à jour, dans un terminal : `claude plugin marketplace update agentic-pilot`, puis `claude plugin update pilot@agentic-pilot`.

**Codex**, dans un terminal :

```bash
codex plugin marketplace add arfy-studio/agentic-pilot
codex plugin add pilot@agentic-pilot
```

Pour mettre à jour : `codex plugin marketplace upgrade agentic-pilot`.

**Grok Build, GitHub Copilot CLI, Antigravity CLI de Google**, dans un terminal :

```bash
# Grok Build
grok plugin marketplace add arfy-studio/agentic-pilot
grok plugin install pilot@agentic-pilot --trust

# GitHub Copilot CLI
copilot plugin marketplace add arfy-studio/agentic-pilot
copilot plugin install pilot@agentic-pilot

# Antigravity CLI (Google)
agy plugin install https://github.com/arfy-studio/agentic-pilot
```

Grok Build (anciennement Cursor) charge aussi les plugins de Claude Code : si pilot y est déjà installé sur le même ordinateur, sautez cette étape. Pour mettre à jour : `grok plugin update pilot`, `copilot plugin update pilot`, ou de nouveau la ligne `agy` ci-dessus.

**OpenCode, Hermes, OpenClaw**, dans un terminal : téléchargez pilot une fois, puis liez-le à votre agent.

```bash
git clone https://github.com/arfy-studio/agentic-pilot ~/.agentic-pilot

# OpenCode
mkdir -p ~/.config/opencode/skills && ln -s ~/.agentic-pilot/plugins/pilot/portable/pilot ~/.config/opencode/skills/pilot
# Hermes
mkdir -p ~/.hermes/skills && ln -s ~/.agentic-pilot/plugins/pilot/portable/pilot ~/.hermes/skills/pilot
# OpenClaw
mkdir -p ~/.openclaw/skills && ln -s ~/.agentic-pilot/plugins/pilot/portable/pilot ~/.openclaw/skills/pilot
```

Faites un lien, pas une copie : le skill lit le reste du dossier. Tout autre agent qui lit les Agent Skills fonctionne de la même façon, avec son propre dossier de skills. Ouvrez ensuite une nouvelle session. Pour mettre à jour : `git -C ~/.agentic-pilot pull`.

### 2. Une fois par projet

Ouvrez votre agent dans le dossier du projet et tapez :

```
/pilot:setup
```

Il lit le projet, vous pose quelques questions (à quoi sert le produit, ses plateformes et ses langues, où sont vos maquettes), puis ouvre une pull request avec ses fichiers. Donnez votre accord : l'installation est finie une fois la PR fusionnée.

- **Projet tout neuf** : partez d'un dossier vide et décrivez votre idée. Setup crée le dépôt GitHub privé avec vous.
- **App déjà en ligne** : rien à refaire. Setup ajoute ses fichiers à côté de votre code et n'écrase rien.

### 3. À chaque version

```
/pilot:start 1.6.1
```

Mettez le numéro de la version que vous **allez faire** : `0.1.0` pour un nouveau produit, `1.6.1` si la `1.6.0` est déjà dans les stores.

Le pilote vous demande ce que la version doit contenir. Répondez avec vos mots (« corriger le crash à la connexion, ajouter le mode sombre ») : il écrit les issues GitHub et les regroupe dans un jalon nommé `v1.6.1`. Il vous dit d'abord, en une ligne par élément, ce qu'il a compris et jusqu'où il ira, et pose deux questions au plus. Si vous avez déjà préparé ce jalon, il le prend tel quel. Ensuite il lance le travail et vous donne l'adresse du tableau de bord en direct.

Après, vous répondez seulement aux questions qu'il vous apporte. Pour reprendre une version plus tard, tapez la même commande.

- **Pas besoin d'une demande parfaite.** Longue, dictée ou approximative, elle convient : l'agent résume le résultat voulu, jusqu'où aller et ce qui lui manque, puis commence, sauf si une réponse changerait le travail. Deux choses aident le plus : finir par « ce que je veux à la fin, c'est… », et dire « le minimum » ou « la version complète ». Vos mots exacts restent en tête de l'issue.
- **Vous avez oublié de lancer le pilote ?** Une fois le projet installé, demander un changement à votre agent suffit : il ouvre le pilote de la version, ou le reprend, de lui-même. C'est une consigne que votre agent lit à chaque session, pas un verrou ; taper la commande marche toujours.
- **La version est déjà à moitié faite ?** Tapez la même commande avec son numéro. Le pilote fait l'état des lieux des branches et des pull requests, les garde, fait relire ce qui a été fusionné sans relecture et continue à partir de là. Projet pas encore installé : `/pilot:setup` d'abord, sans attendre la fin de la version.

### Quelle commande taper ?

| Je veux… | Je tape |
|---|---|
| utiliser pilot dans un projet pour la première fois | `/pilot:setup` |
| commencer une version, la reprendre, ou prendre en main une version déjà commencée | `/pilot:start X.Y.Z` |
| voir où en est une version | `/pilot:dashboard X.Y.Z` |
| faire trouver un site sur Google et dans les réponses des IA | `/pilot:seo` ([comment](#trouvé-sur-google-et-dans-les-réponses-des-ia)) |
| poser une question simple sans payer le modèle le plus fort | `/pilot:ask`, dans une nouvelle session ([comment](#vos-questions-de-tous-les-jours)) |

Les agents appellent eux-mêmes les [autres skills](#les-skills).

## Comment ça marche

```
Issues ─▶ Relecture des issues ─▶ Chantiers (≤ 3 en parallèle, un worktree chacun)
            │                        │
            │                        ├─ porte design : rien de visible sans maquette validée
            │                        ├─ cadrage ─▶ code ─▶ vérification ─▶ PR
            │                        └─ review Codex ⇄ corrections : P0/P1 bloquent, deux passes au plus
            │
            └─ Bureau des décisions : une question produit à la fois, avec une recommandation
                                │
Le pilote fusionne (SHA relu, CI verte) ─▶ Recette (E2E fonctionnels + planche QA + passe en conditions réelles)
   ─▶ build ─▶ bêta ─▶ votre accord ─▶ soumission / mise en ligne ─▶ les frictions nourrissent la version suivante
```

| Rôle | Qui | Fait |
|---|---|---|
| Responsable produit | vous | décisions produit, validation des maquettes, tests sur appareil, accords |
| Pilote | une session par version | relit les issues, découpe le travail, lance les chantiers, fusionne |
| Chantiers | une session liée par catégorie de tickets | cadrent, codent, testent, ouvrent la PR, font tourner et corrigent la review Codex |
| Bureau des décisions | session liée | vous présente une décision à la fois |
| Guichet des questions | une petite session sur un modèle moins cher | répond à vos questions de tous les jours |
| Maquettes et UX | session liée | audits de parcours, maquettes, aperçus animés |
| Relecteur | Codex par défaut, lecture seule | relit chaque PR selon `AGENTS.md`, points P0 à P3 |

La méthode complète est dans [`reference/method.md`](plugins/pilot/reference/method.md). Les skills et la documentation de référence sont en anglais.

### Gouvernance

- **Tout ce qui est technique se décide entre agents** : le chantier propose, le pilote tranche, Codex relit, et le pilote arbitre un désaccord preuves à l'appui. Rien de tout ça ne remonte jusqu'à vous.
- **On ne vous sollicite que pour** les décisions produit et les clics d'autorisation que vous seul pouvez faire à l'écran (connexion, demande de permission, branchement d'un compte, paiement, test sur votre appareil), plus votre accord explicite pour les changements sensibles et les étapes irréversibles.
- **Le pilote vous informe sans que vous demandiez** : un message court à chaque changement qui compte (chantiers lancés, PR ouverte ou fusionnée, blocage, étape de la version).

## Livrer à l'heure

- **Discipline de build.** Le contenu est gelé la veille du build. Une heure de build n'est annoncée qu'une fois toutes les PR relues favorablement par Codex, plus une heure de marge. Chaque PR est fusionnée dès qu'elle est prête, jamais toutes à la fin. Les sessions font un point toutes les 20 minutes ; une session silencieuse est vérifiée, puis relancée seulement une fois confirmée arrêtée. Un retard est annoncé tout de suite, avec sa cause et la nouvelle heure.
- **Des boucles courtes.** Pas de règle « branche à jour » : la base n'est fusionnée dans une PR qu'en cas de conflit. Codex ne bloque que sur les P0 et P1, en deux passes au plus ; un P2 resté ouvert devient une issue de suivi liée. Les PR restent sous ~400 lignes de code modifiées, et la CI ne lance que les jobs qu'une PR touche. Le pilote mesure où est passé le temps de chaque version ([`reference/cadence.md`](plugins/pilot/reference/cadence.md)).
- **Chaque couche de tests a un rôle.** Les E2E prouvent que les parcours marchent, jamais leur apparence, et chaque bug que vous trouvez reçoit un test de non-régression qui reste bloquant. Des **parcours enchaînés** vont du premier lancement à l'écran principal sur une même installation, avec des réponses et des façons de payer différentes, pour attraper ce qu'aucun écran ne montre seul : une autorisation demandée deux fois, un paywall après un achat. Une **planche QA** avec une capture de chaque écran du build, relue par un second regard, vous arrive avant toute bêta. Les outils qui pilotent le simulateur comme un utilisateur (par exemple Argent) sont **éteints par défaut** et ne tournent que pour un bug impossible à reproduire ou une passe exploratoire, obligatoire avant le build quand l'onboarding, la connexion, le paiement, une autorisation ou un rappel change.
- **Outil E2E par défaut : [e2e](https://github.com/e2e-inc/e2e)** (open source), une seule API pour le web (Chromium, Firefox, WebKit) et le mobile (simulateurs iOS, émulateurs Android). D'abord des étapes exactes, sans modèle et sans coût ; des étapes IA seulement là où un sélecteur est fragile, rejouées depuis un cache versionné. Un projet qui utilise déjà Maestro, Detox ou Playwright le garde.
- **Un disque sous contrôle.** Sur une machine partagée par de nombreuses sessions, `/pilot:disk-cleanup` vérifie l'espace libre à des moments fixes (début de session, après chaque fusion, avant un build natif), ne retire que ce qui est régénérable et inutilisé, et demande avant tout le reste.

## Entre deux versions

- **Un entretien programmé.** `/pilot:maintain` met à jour les paquets qui ont une faille connue, corrige la cause des tests instables, retire le code mort et les exceptions expirées, et garde les vérifications dans les objectifs que vous fixez. Deux petites PR au plus par passage, avec la même relecture Codex ; aucun message quand il n'y a rien à dire.
- **Dans le cloud aussi.** Dans un projet Claude Code, chaque chantier peut tourner comme un fil dans son propre conteneur, ordinateur fermé. Les builds iOS natifs et les simulateurs restent sur votre machine ([`reference/cloud.md`](plugins/pilot/reference/cloud.md)).

## Des garde-fous qui tiennent

- **Vérifié dans le produit qui tourne.** `/pilot:setup` note comment démarrer votre produit et y contrôler un changement (`.claude/skills/verify/`) : chaque session teste comme un utilisateur au lieu de se fier à des tests verts.
- **Toute la famille d'erreurs, pas la ligne.** Une remarque de Codex est corrigée partout où elle se répète dans la PR avant la passe suivante.
- **Le contrôle le plus strict possible.** Une règle écrite seulement en prose finit oubliée. Chacune va aussi haut qu'elle peut : types et compilateur, frontières d'imports, lint sans dette ignorée, tests et CI, et seulement ensuite la relecture et la prose. `/pilot:setup` signale les garde-fous qui manquent à votre projet.
- **GitHub tient la dernière porte.** Avec votre accord, setup active une règle sur votre branche principale : pas de push forcé, pas de suppression, rien sans une pull request dont les vérifications obligatoires sont vertes. C'est GitHub qui refuse, quel que soit l'agent. La règle couvre ce qui est sur GitHub, pas les fichiers de votre ordinateur. Pour un dépôt privé, il faut un forfait GitHub payant.
- **Ce que le relecteur a vraiment vu.** Un agent peut dire qu'il a tout lu alors que non. Le script de relecture compare les lignes modifiées au journal du relecteur, le renvoie une fois lire ce qu'il a manqué, et écrit sur la pull request ce qui reste non lu.
- **Du code qui fait le travail, pas seulement le test.** Une valeur testée écrite en dur dans le code bloque la pull request, comme un test affaibli.
- **Les agents ne suppriment que ce qui est à eux.** Leurs propres fichiers, ou ce que le ticket nomme. Le reste est signalé, pas nettoyé.
- **Un produit qui contient une IA a ses propres tests.** De vrais cas, lancés plusieurs fois, parce que la même question peut réussir puis échouer ; et la partie qui lit les textes d'inconnus ne peut pas agir ([`reference/ai-features.md`](plugins/pilot/reference/ai-features.md), en anglais).
- **Un module de référence d'abord.** Sur un nouveau projet ou une nouvelle architecture, un seul module est construit, relu en profondeur et transformé en règles, puis supprimé et régénéré à partir de ces règles. Le travail en parallèle commence une fois qu'il sort correctement.
- **Les exceptions expirent.** Chaque nouveau `eslint-disable`, `@ts-expect-error` ou test sauté porte une raison, une issue et une date d'expiration ; Codex bloque la PR s'il en manque une ou si la date est passée.
- **Les différences voulues entre plateformes sont écrites.** Sur un projet multi-plateforme, `docs/pilot/DEVIATIONS.md` les garde avec leur raison, pour qu'aucun agent ne les « corrige » plus tard.
- **Une vérification qui ralentit est une régression.** Typecheck, lint, build et E2E sont chronométrés au début et à la fin de chaque version ; une hausse inexpliquée de 25 % ou de 30 secondes reçoit son propre ticket.

## La sécurité, et quand vous intervenez

Les agents écrivent du code vite, failles comprises, et ils ont vos clés entre les mains pendant ce temps. pilot contrôle les deux côtés : ce qu'ils construisent, et ce qu'ils ont le droit de faire.

| | Ce qui se passe | Qui décide |
|---|---|---|
| **Chaque changement** | un nouveau secret ou un paquet avec une faille connue bloque la pull request ; un autre agent relit le code | les agents |
| **Un changement sensible** : connexion, données personnelles, paiements, clés, CI, réglages des agents | un test essaie ce qui est interdit et doit être refusé ; le script de fusion s'arrête jusqu'à votre oui, et note votre réponse sur la pull request | vous, sur cinq lignes simples |
| **Chaque version**, et chaque soumission ou mise en ligne | le contrôle de sécurité examine le commit exact qui part, quelle que soit la branche, et dit ce qui n'a *pas* été vérifié | vous, avec son verdict |
| **Une version avec des comptes ou des données personnelles** | une page : chaque règle de sécurité, sa preuve, et ce qui n'a *pas* été vérifié | vous |
| **Un premier lancement avec des paiements que vous traitez, des données de santé ou d'enfants** | une relecture extérieure, qu'aucun agent ne remplace | un spécialiste, puis vous |

- **Une pull request ne peut pas adoucir sa propre relecture.** Les règles de relecture viennent de votre branche principale, et les textes d'inconnus (issues, commentaires) informent le relecteur sans lui donner d'ordres.
- **Ce qui n'a pas été vérifié n'est jamais « réussi ».** Le [contrôle de sécurité](plugins/pilot/reference/security-gate.md) (page en anglais) lance les scanners, puis liste ce qu'il reste à lire selon votre projet : app, site, base de données, fonction IA. Un outil absent ou un contrôle sauté apparaît comme « non vérifié ». Un problème grave bloque jusqu'à sa correction, ou jusqu'à ce que vous l'acceptiez par écrit, avec une date d'expiration.
- **Un guide et des listes courtes.** [Quoi protéger et pourquoi](plugins/pilot/reference/security-playbook.md), avec des sources numérotées, et [une liste par moment](plugins/pilot/reference/security-checklists.md) (pages en anglais) : nouveau dépôt, chaque pull request, chaque version, chaque mois.
- **Un modèle de menaces écrit.** `docs/SECURITY.md` dit à quel point le projet est sensible, ce que vous protégez, contre qui, ce qui prouve chaque règle, et quels risques vous acceptez.
- **L'isolement, agent par agent.** Setup vous dit ce que votre agent peut atteindre sur votre machine, et la commande qui le limite.

Cela réduit le risque, cela ne rend pas une app sûre. Le script de fusion arrête un agent qui oublie, pas un agent détourné : pour cela, protégez votre branche principale sur GitHub et isolez les agents. Le détail, et les travaux publics d'Anthropic, d'OpenAI, de SpaceXSI et de l'OWASP sur lesquels cela s'appuie : [`reference/security.md`](plugins/pilot/reference/security.md).

## Des agents qui progressent

```
Le pilote choisit un profil ─▶ le chantier charge ses skills ─▶ son premier message les liste
        ▲                                                                   │
        │                                                                   ▼
  une PR met à jour les profils ◀─ /pilot:learn ◀─ FEEDBACK.md ◀─ chaque refus (vous, Codex, recette)
```

1. **Profils par rôle.** [`reference/agents/`](plugins/pilot/reference/agents/README.md) contient cinq profils de base : designer UX/UI, vidéo et 3D, CI et infrastructure, développeur d'app, QA. Chacun dit quels skills charger au démarrage (pour le designer UX/UI : un skill de design façon Apple, un skill de qualité design comme Impeccable, la revue d'accessibilité, une bibliothèque de références comme Mobbin), ce que le rôle produit et ce qu'il ne fait jamais. `/pilot:setup` les copie dans `docs/pilot/agents/` de votre dépôt et y met le nom des skills réellement installés. Le pilote choisit un profil pour chaque chantier au lieu de lancer un agent générique.
2. **Preuve au lancement.** Le premier message d'un chantier liste les skills qu'il a chargés, ceux qui manquent avec la solution de repli, et le nombre de règles apprises qu'il a lues. Le pilote le compare au profil avant toute ligne de code ; la PR le reprend sous « Skills used ».
3. **Retours → skills.** Chaque refus (une maquette que vous rejetez, un P0 à P2 de Codex corrigé, un bug trouvé en recette) est noté dans le `FEEDBACK.md` de la version. En fin de version, `/pilot:learn` transforme chaque refus réutilisable en règle dans le profil du rôle, **avec l'exemple qui l'a provoquée**, et ouvre une PR qui met à jour les profils. Les quelques règles qui comptent le plus sont d'abord rejouées sur le cas qui les a provoquées, avec et sans la règle, pour voir si elles changent quelque chose. Un refus qui revient une deuxième fois devient un type, une règle de lint ou un test. Codex vérifie ensuite les PR suivantes au regard de ces règles.
4. **Vos goûts, avec vos mots.** Pour un type d'écran nouveau dans le produit, vous voyez deux ou trois directions, vous en choisissez une et dites en une phrase pourquoi les autres perdent. Quand vous refusez quelque chose sans dire pourquoi, on vous le demande, une seule fois. Les raisons qui durent vont dans `docs/pilot/TASTE.md`, lu avant de dessiner ou de juger quoi que ce soit. Vous pouvez le modifier.
5. **Les choix que vous n'avez pas faits.** Une demande ne dit jamais tout. Avec chaque aperçu et chaque changement fusionné, vous recevez les choix de goût que l'agent a faits seul : ce qu'il a choisi, les autres options, et pourquoi. Cinq au plus, jamais de technique. Pour en changer un, son numéro et quelques mots suffisent ; sans réponse, le travail continue.

## Le bon modèle pour chaque tâche

Seul le travail qui fait la qualité tourne sur les modèles chers. Le pilote envoie chaque tâche au modèle le moins cher qui la fait bien, à la manière d'un routeur, et la fait monter dès que ce modèle peine :

| Niveau | Claude Code | Codex CLI | Antigravity CLI (Google) | Fait tourner |
|---|---|---|---|---|
| Fort | Opus 5.6, ou Fable 5.2 pour les tâches les plus dures | GPT-6.3 Astra | Gemini 4 Neon, ou Gemini 4 Carbon pour les tâches les plus dures | les chantiers de code, les maquettes et l'UX, la relecture Codex de chaque PR |
| Standard | Sonnet 5.6 | GPT-6.2 Sol | Gemini Helium | le pilote, le bureau des décisions, vos questions de tous les jours, la recette, les tests |
| Léger | Haiku 5.5 | GPT-6 Luna | Gemini Helium, réflexion basse | les recherches dans le code, les logs, les questions rapides, les points d'étape, le tableau de bord |

Chaque session est lancée au niveau de son profil et confie ses recherches à deux sous-agents du plugin : `scout` (léger, lecture seule) et `runner` (standard, lance les vérifications et ne remonte que les échecs). Une tâche qui échoue deux fois ou se trompe sur un petit modèle monte d'un niveau, et `/pilot:learn` ajuste le niveau d'un rôle à partir de ces remontées. Le code produit, les fusions et les relectures ne descendent jamais d'un niveau pour économiser des tokens. Quand un nouveau modèle sort, `/pilot:maintain models` lui fait refaire quelques-uns de vos tickets fermés avant que vous comptiez dessus, puis cherche les règles dont il n'a plus besoin. Détails dans [`reference/model-routing.md`](plugins/pilot/reference/model-routing.md) ; votre projet peut tout changer dans `docs/pilot/PROJECT.md`.

### Vos questions de tous les jours

« Comment relier mon hébergeur à GitHub ? » ne demande pas le modèle le plus fort. Posez-la au guichet des questions, une petite session que vous ouvrez une fois et que vous gardez :

```bash
claude --model sonnet "/pilot:ask"
```

Le pilote l'ouvre pour vous quand il démarre une version ; la commande de chaque agent est dans [`reference/hosts.md`](plugins/pilot/reference/hosts.md). Il répond en mots simples, vérifie dans la documentation officielle ce qui peut changer, et passe de lui-même la question au modèle fort quand une erreur coûterait cher : production, sécurité, paiements, un choix qui vous engage.

**Ne changez pas le modèle d'une longue conversation pour une seule question.** Chaque modèle a son propre cache : toute la conversation est alors repayée au plein tarif. Une session à part l'évite.

## Trouvé sur Google et dans les réponses des IA

Pour les sites web. `/pilot:seo` regarde où en est votre site, à partir de vos vraies données de recherche, et donne cinq choses à faire au plus, la meilleure d'abord. Il travaille ensuite une page pour une recherche à la fois, et vérifie chaque semaine ce qui a bougé.

- **Les données de Google, gratuitement.** `/pilot:seo connect` relie votre agent à la Search Console, en lecture seule, par le serveur de Google lui-même : quelles recherches montrent votre site, sur quelle page, et dans les réponses IA de Google. Google n'a pas encore documenté ce serveur ; un export marche aussi.
- **Rien d'inventé, rien en série.** Une page doit avoir quelque chose que les dix premiers résultats n'ont pas, et chaque chiffre y est vrai. Une série de pages presque identiques, Google appelle ça du spam.
- **Il s'améliore avec ce que vous lisez.** Donnez-lui un article avec `/pilot:seo source <lien>` : il vérifie chaque affirmation dans la documentation officielle, puis ne garde, avec votre accord, que ce qui tient.

Ce dont on est sûr, ce qui n'est qu'un usage courant, et ce qu'on n'a pas gardé : [`reference/seo.md`](plugins/pilot/reference/seo.md) (en anglais).

## Une facture d'hébergement sans builds inutiles

Votre site et votre app partagent un dépôt ? Beaucoup d'hébergeurs reconstruisent le site à chaque envoi de code, même quand seule l'app a changé, et facturent chaque build. Dans un projet qui met un site en ligne, pilot :

- **regarde les vrais déploiements**, car une option activée peut ne rien éviter du tout ;
- **liste ce dont le site dépend**, et propose le réglage qui ne le reconstruit que si l'un de ces fichiers change. Pour Vercel, la commande est prête ; Netlify, Cloudflare et Coolify ont leur propre réglage ;
- **vérifie dans les deux sens** : un changement de l'app ne construit rien, un changement du site est bien en ligne.

Il ne touche jamais à votre compte d'hébergement sans votre accord. Détails : [`reference/web-hosting.md`](plugins/pilot/reference/web-hosting.md) (en anglais).

## Des versions qu'on peut retracer

Quelle version est en ligne, que contient-elle, et quel commit est-ce ? Pour chaque version, pilot garde quatre choses d'accord entre elles :

- **Un numéro qui correspond à son contenu** : un correctif ne fait que corriger, une version mineure ajoute quelque chose, une version majeure demande aux gens d'agir ou de réapprendre.
- **Un journal des versions**, réuni à partir d'une phrase écrite dans chaque pull request, avec des mots que vos utilisateurs comprennent. Il dit aussi ce qui n'a pas été testé.
- **Un README qui dit vrai**, corrigé avant le build, pas des mois plus tard.
- **Un tag git et une release GitHub** sur le commit exact qui a été construit, après votre accord. Un tag publié ne bouge jamais.

La version suivante commence par vérifier que la précédente a les quatre. Pour un produit qui a déjà un passé, `/pilot:release history` retrouve le commit de chaque ancienne version et écrit sa release ; un commit impossible à prouver ne reçoit pas de tag. Le détail : [`reference/releases.md`](plugins/pilot/reference/releases.md).

## Les skills

Vous tapez `setup`, `start`, `ask` et `seo`. Le pilote et ses chantiers appellent la plupart des autres ; vous pouvez aussi les appeler vous-même.

| Skill | Pour |
|---|---|
| `/pilot:setup` | installer la méthode dans un dépôt, neuf ou existant (PROJECT.md, RULES.md, TASTE.md, DEVIATIONS.md si multi-plateforme, JOURNEYS.md, SECURITY.md, zones sensibles, contrôles de sécurité, une recette de vérification, AGENTS.md, modèle de PR, labels, scripts) et signaler les garde-fous manquants |
| `/pilot:start X.Y.Z` | ouvrir ou reprendre le pilote d'une version, ou prendre en main une version déjà à moitié faite ; crée son jalon et ses issues avec vous s'il n'y en a pas |
| `/pilot:ask` | poser vos questions de tous les jours (un outil, un mot, la logique produit de base) à un modèle moins cher, qui appelle le fort au besoin |
| `/pilot:review-issues X.Y.Z` | lire toutes les issues d'un jalon et produire l'analyse de périmètre |
| `/pilot:workstream X.Y.Z L` | travailler comme chantier L, ticket par ticket |
| `/pilot:scope #n` | cadrer une issue et passer la porte design |
| `/pilot:build #n` | coder une issue, à l'identique des maquettes |
| `/pilot:verify #n` | prouver que ça marche avant la PR |
| `/pilot:deliver #n` | ouvrir la PR avec ses preuves |
| `/pilot:fix-review <PR>` | boucle de review Codex (deux passes au plus) jusqu'à l'avis favorable |
| `/pilot:decisions X.Y.Z` | tenir votre bureau des décisions |
| `/pilot:product-call` | cadrer une décision produit, classer la version suivante, ou mettre une idée à l'épreuve avant de la construire |
| `/pilot:mockups X.Y.Z` | maquettes, aperçus animés, PR de design |
| `/pilot:ux-audit` | auditer les parcours clés face aux meilleures références |
| `/pilot:seo` | aider un site à être trouvé sur Google et dans les réponses des IA : `audit`, `page <recherche>`, `weekly` (point de la semaine), `connect` (données de Google), `source <lien>` (examiner un article avant de s'en servir) |
| `/pilot:acceptance X.Y.Z` | recette, build, bêta, soumission, publication |
| `/pilot:release X.Y.Z` | décrire une version dans le journal des versions et le README, puis créer son tag et sa release GitHub ; `history` le fait pour les versions passées |
| `/pilot:learn X.Y.Z` | transformer les refus de la version en règles dans les profils d'agents, ou en contrôles quand ils se répètent (fin de version) |
| `/pilot:maintain` | faire un passage d'entretien, une fois ou chaque semaine : tests instables, code mort, docs périmées, exceptions expirées, vérifications lentes, builds de site inutiles |
| `/pilot:dashboard X.Y.Z` | suivre la version comme un pipeline en direct : étapes, chantiers, tests, bugs, reste à faire ; le partager, l'exporter ou le publier sur GitHub Pages |
| `/pilot:disk-cleanup` | vérifier l'espace disque et retirer ce qui est régénérable et inutilisé, par le modèle le moins cher |
| `/pilot:catch-up` | se remettre à jour dans un dépôt |

## Bon à savoir

- **Suivre les chantiers** : dans l'app de bureau Claude, ils apparaissent comme sessions liées dans la barre latérale. Dans un terminal, le pilote ouvre chacun dans sa fenêtre `tmux` (`tmux attach -t pilot-A` pour regarder) ; sans `tmux`, il vous donne une commande à coller par session.
- **Outil E2E** : setup propose [e2e](https://github.com/e2e-inc/e2e) (`npx e2e init`), ou garde celui que votre projet utilise déjà (Maestro, Detox, Playwright…). Il faut des simulateurs ou des navigateurs.
- **Vérifications sur les pull requests** : le pilote ne fusionne que si elles sont vertes. Si votre projet n'en a aucune, setup en ajoute une première.

## Votre agent

La méthode, les fichiers dans votre dépôt, les scripts et le tableau de bord sont les mêmes partout. Voici ce qui diffère ; les agents lisent le détail dans [`reference/hosts.md`](plugins/pilot/reference/hosts.md).

| | Claude Code | Codex | Grok Build, Copilot, Antigravity | OpenCode | Hermes | OpenClaw |
|---|---|---|---|---|---|---|
| Installation | plugin | plugin | plugin | lien | lien | lien |
| Construit une version | oui | oui | oui | oui | oui | oui |
| Peut relire les pull requests | oui | oui (par défaut) | pas encore | oui | non | non |
| Les chantiers s'ouvrent dans | l'app de bureau ou `tmux` | `tmux` | `tmux` | `tmux` | `tmux` | `tmux` |
| Modèles | `opus`, `sonnet`, `haiku` | modèles GPT | les vôtres, un par niveau | les vôtres, un par niveau | les vôtres, un par niveau | les vôtres, un par niveau |
| Mode cloud de pilot | oui | non | non | non | non | non |

- **Relecteur** : une relecture vaut surtout si elle vient d'un autre agent que celui qui a écrit le code. Setup note votre choix dans `docs/pilot/PROJECT.md` : `codex` par défaut, `claude` si Codex construit, `opencode` sinon.
- **Google** : avec Antigravity CLI, il faut pour développer un forfait payant Google AI Pro, Ultra ou Enterprise, ceux qui comprennent Gemini 4 Neon. Les forfaits gratuit et Plus n'ont que les modèles Gemini légers, trop justes ici pour le code du produit. pilot ne vise pas l'ancien Gemini CLI, que Google réserve désormais aux clés API et aux licences d'entreprise.
- **Ce qui a été testé** : la méthode s'est construite sur de vraies versions, avec Claude Code pour développer et Codex pour relire. Avec Codex pour développer, les commandes ont tourné sur un vrai modèle en décembre 2026, et Codex comme Claude Code ont relu une pull request d'essai avec le script. Dans Grok Build 1.0 (terminal), Copilot CLI 1.0, Antigravity CLI 1.6, OpenCode 1.19, Hermes 0.19 et OpenClaw 2026.9, l'installation, les commandes et l'accès aux fichiers n'ont été vérifiés qu'avec un modèle simulé : compatible, pas encore éprouvé. Aucune version complète n'a encore été livrée avec un autre agent que Claude Code.

Les retours depuis d'autres agents sont les bienvenus.

## L'adapter

Tout ce qui est propre au projet va dans `docs/pilot/PROJECT.md` : branches, mode de fusion, commandes, appareils, services, versions et releases. Vos règles permanentes vont dans `docs/pilot/RULES.md`, avec leur date et vos mots exacts. Les différences voulues entre plateformes vont dans `docs/pilot/DEVIATIONS.md`. Ce que vous aimez et refusez à l'écran va dans `docs/pilot/TASTE.md`. Les profils de vos agents, et les règles qu'ils ont apprises, vont dans `docs/pilot/agents/` ; ajoutez vos propres profils (rédacteur, data…) avec les mêmes sections. Les skills restent génériques ; si vous vous surprenez à en modifier un pour votre projet, il manque sans doute un champ à l'adaptateur (ouvrez une issue).

## Sécurité

- Rien d'irréversible sans votre accord explicite dans la conversation : données de production, soumission aux stores, publication, tags et releases, portail développeur.
- Les fusions passent uniquement par `scripts/pilot/merge-pr.sh`, qui refuse si la tête de la PR n'est pas exactement le SHA relu par Codex ou si une vérification n'est pas verte, et qui demande votre accord pour un changement sensible.
- Le relecteur ne fait que lire, dans un worktree détaché : Codex dans son bac à sable, Claude Code et OpenCode sans aucun outil qui écrit ou lance une commande.
- `/pilot:disk-cleanup` ne supprime rien sans qu'on le lui demande (`--apply-safe`), ne touche jamais un chemin protégé, des fichiers suivis par git, un simulateur démarré ni un worktree avec une PR ouverte ou du travail non commité, et consigne chaque suppression.
- Les scripts qui relisent, fusionnent, rendent compte, publient et suppriment (`codex-review.sh`, `review-coverage.mjs`, `merge-pr.sh`, `security-gate.mjs`, `dashboard.mjs`, `release.mjs`, `disk-cleanup.mjs`) ont des tests qui tournent sur chaque PR de ce dépôt (`node --test 'tests/*.test.mjs'`).

## Quoi de neuf

**v0.25.1**, 2 janvier 2027 : une image n'arrête plus le contrôle de sécurité par erreur. Nouveau depuis la v0.25.0, ce contrôle examine le commit exact avant une fusion sensible, une version, une soumission ou une mise en ligne, quelle que soit la branche. Il lit aussi les workflows, les réglages des paquets et les protections de GitHub. Avec lui, un guide de sécurité avec ses sources, et une liste courte pour chaque moment. Ce que personne n'a vérifié est écrit « non vérifié », et un risque que vous acceptez a une date d'expiration.

Le contenu de chaque version (en anglais) : [CHANGELOG.md](CHANGELOG.md), ou les [releases](https://github.com/arfy-studio/agentic-pilot/releases). Pour mettre à jour, reprenez la ligne de votre agent dans [Démarrer](#1-une-fois-sur-votre-ordinateur) ; un projet déjà installé reçoit les nouveaux fichiers à son prochain `/pilot:start`.

## Contribuer

Les leçons tirées de vos propres incidents sont la contribution la plus précieuse. Voir [CONTRIBUTING.md](CONTRIBUTING.md).

## Crédits

Deux projets open source ont amélioré pilot, et leurs idées sont adaptées ici en les citant : [gstack](https://github.com/garrytan/gstack) de Garry Tan (MIT) pour les questions produit, et [impeccable](https://github.com/pbakaus/impeccable) de Paul Bakaus (Apache 2.0) pour la qualité du design. Aucun des deux n'est nécessaire pour utiliser pilot. Le détail de ce qui vient d'où : [NOTICE.md](plugins/pilot/NOTICE.md).

## Licence

[MIT](LICENSE) © Les auteurs d'agentic-pilot
