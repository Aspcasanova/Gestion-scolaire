# Gestion-scolaire
Application de gestion scolaire d'école privée

## Version v73

- Mise à jour PWA visible avec activation contrôlée.
- Avertissement immédiat si le stockage local devient saturé.
- Navigation améliorée au clavier : lien d’accès rapide, focus sur la vue active et repérage de la page courante.
- En-têtes HTTP renforcés pour limiter le cliquage malencontreux et les types de fichiers inattendus.

## Version v74

- Mise à jour PWA reconnue même lorsqu’une nouvelle version attend déjà avant le démarrage.
- Correction du lien d’accès rapide au contenu pour éviter toute modification de la route applicative.
- Avertissement renforcé en cas d’échec du chiffrement ou de saturation du stockage local.
- En-têtes de sécurité appliqués à toutes les ressources du site.

## Version v75

- Interface application modernisée : barre supérieure, navigation latérale, cartes et tableaux mieux hiérarchisés.
- Thème clair/sombre disponible depuis l’en-tête, avec préférence mémorisée.
- Mise en page mobile améliorée : indicateurs en deux colonnes, sélecteur d’établissement compact et navigation adaptée.

## Version v76

- Nouvel habillage complet des écrans Super-utilisateur et Super Admin.
- Formulaire de clé de console plus lisible, avec bouton afficher/masquer et fond dédié.
- Formulaire de configuration Google harmonisé avec le reste du portail.

## Déploiement — Cloudflare Pages

Le dépôt est un site statique prêt à l'emploi (aucun build). Le fichier `_headers` configure le cache de la PWA.

1. Créez un compte sur [dash.cloudflare.com](https://dash.cloudflare.com).
2. **Workers & Pages** → **Create** → onglet **Pages** → **Connect to Git** → sélectionnez le dépôt GitHub `Aspcasanova/Gestion-scolaire`.
3. Réglages : Framework preset = *None*, Build command = *(vide)*, Build output directory = `/`, branche de production = `main` → **Save and Deploy**.
4. Le site est en ligne sur `https://<nom-du-projet>.pages.dev`.
5. **Domaine personnalisé** : onglet **Custom domains** → ajoutez `kalanko.com` puis `www.kalanko.com` ; suivez l'assistant pour pointer les serveurs de noms du domaine vers Cloudflare (chez Namecheap : Domain List → Manage → Nameservers → Custom DNS).
6. Le HTTPS est généré automatiquement ; chaque `git push` sur `main` redéploie le site.


## Portail Super Admin — kalanko.com/#/admin

Page dédiée à la création et la supervision des établissements du groupe, protégée par **connexion Google** (le compte Google est la seule clé du portail ; les autres comptes se connectent toujours avec leur identifiant habituel).

### Configuration (une seule fois, ~5 minutes, gratuit)

1. Ouvrez `https://kalanko.com/#/admin` (lien aussi disponible sur l'écran de connexion).
2. Suivez les instructions affichées : sur [console.cloud.google.com → Identifiants](https://console.cloud.google.com/apis/credentials), créez un **ID client OAuth** de type *Application Web* avec origine autorisée `https://kalanko.com`.
3. Collez l'ID client et votre email Google dans l'écran de configuration : le premier compte Google connecté devient le **compte propriétaire**.
4. Depuis le portail, ajoutez d'autres emails Google autorisés si besoin (associé-gérant…).

Le portail permet de : créer une école, voir les statistiques consolidées du groupe, créer le premier accès du directeur (invitation WhatsApp), créer et synchroniser le **dossier structuré** de chaque école.

> Note : la vérification du compte Google est faite côté navigateur (site statique sans serveur). Pour une vérification serveur et une synchronisation multi-appareils des données, une étape suivante avec Cloudflare Workers + D1 sera nécessaire.

### Dossier structuré de l'école (Chrome / Edge sur ordinateur)

Boutons **📁 Dossier** et **🔄 Sync** (portail promoteur et Super Admin) : l'application crée un dossier au nom de l'école avec l'arborescence :

```
Nom de l'école/
├── lisez-moi.txt
├── informations.json
├── 01_Eleves/eleves.csv
├── 02_Personnel/enseignants.csv, personnel.csv
├── 03_Finances/paiements.csv, salaires.csv, depenses.csv, tresorerie.json
├── 04_Notes_Bulletins/notes.csv
├── 05_Documents/
├── 06_Sauvegardes/sauvegarde-AAAA-MM-JJ.json
└── 07_Historique/journal.json
```

- **🔄 Sync** met à jour tous les fichiers et ajoute la sauvegarde complète datée du jour (les anciennes sauvegardes sont conservées). L'application n'écrit que dans le dossier choisi ; elle ne supprime jamais un fichier.
- Sur un navigateur sans accès aux dossiers (Firefox, Safari, mobile), un repli exporte les mêmes fichiers en téléchargements.
- **Limite honnête** : un site web ne peut pas verrouiller des fichiers au niveau du système d'exploitation — une personne ayant accès à la machine pourrait modifier un fichier. La protection fiable reste la sauvegarde datée (restaurable dans *Paramètres > Sauvegarde*) et le journal d'audit (`07_Historique`), qui révèle toute divergence. Un `lisez-moi.txt` dans le dossier le rappelle.

## ☁️ Sauvegarde Cloud — Cloudflare D1 (gratuit)

Toutes les données restent stockées localement (hors ligne), **et** une copie de secours est envoyée sur Cloudflare : récupérable sur n'importe quel appareil avec la **clé de sauvegarde**. Une clé = tout le groupe (comptes, écoles, historiques). Sauvegarde automatique 15 s après chaque modification (désactivable). Historique : les 5 dernières versions de chaque bloc sont conservées côté serveur.

### Configuration (une seule fois, ~5 minutes, gratuit)

1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Storage & Databases** → **D1 SQL Database** → **Create** : nom `kalanko-backups`, laissez les options par défaut (offre gratuite : 5 Go, largement suffisant).
2. **Workers & Pages** → votre projet (kalanko) → **Settings** → **Functions** → **D1 database bindings** → **Add binding** : nom de la variable **`DB`**, sélectionnez `kalanko-backups` → **Save** (redéploiement automatique).
3. Dans l'application : **Paramètres → ☁️ Sauvegarde Cloud** → **🔑 Générer la clé** → **⬆️ Sauvegarder maintenant**. Les tables se créent automatiquement au premier envoi.
4. Sur un autre appareil (nouveau téléphone, nouvel ordinateur, après une panne…) : ouvrez kalanko.com → Paramètres → ☁️ → **⬇️ Restaurer depuis le cloud** → collez la même clé. Toutes les données du groupe reviennent (comptes, écoles, élèves, notes, finances).

Le portail promoteur dispose aussi de **☁️ Tout sauvegarder** (groupe entier) et **☁️ Cloud** par école.

> À savoir : la clé sert de mot de passe d'accès à la sauvegarde : conservez-la comme un mot de passe, toute personne la connaissant peut lire ou remplacer la sauvegarde. L'API refuse les données > ~1,9 Mo par bloc (divisez le groupe en plusieurs clés si besoin). La vérification Google du portail Super Admin et cette sauvegarde ne créent aucune synchronisation temps réel entre appareils : le dernier qui sauvegarde fait foi — pour du multi-appareils temps réel, la prochaine étape serait de faire de D1 la source de données principale (Workers API complète).

## 🔑 Connexion Google pour tous (postes compris)

Une fois la connexion Google configurée (Portail Super Admin, voir plus haut), **tout le monde se connecte avec son compte Google — plus de formulaire** :

1. **Promoteur / Super Admin** : son email Google (propriétaire du portail) ouvre automatiquement l'application en accès promoteur complet — sans aucun compte à créer.
2. **Postes (directeur, comptable, enseignant, surveillant)** : le promoteur crée chaque accès dans *Portail promoteur → 👤 Créer un accès* ou *Paramètres → Utilisateurs* en renseignant simplement le **nom + email Google + rôle + école(s)** (l'identifiant est déduit de l'email ; mot de passe inutile).
3. Sur chaque poste (ordinateur du directeur, téléphone de l'enseignant…) : installation de l'application, puis **bouton Google** → accès immédiat aux seules données de son rôle.

- L'écran de connexion affiche le bouton Google en principal ; un lien discret *« Utiliser un identifiant / code d'activation »* conserve la connexion classique (utile hors ligne ou avant configuration Google — l'invitation WhatsApp par code d'activation reste disponible pour un compte sans email Google).
- Le badge **G** dans la liste des utilisateurs signale les comptes à connexion Google.
- Un même email Google ne peut être rattaché qu'à un seul compte.
- À savoir : le site étant statique (sans serveur), Google prouve l'identité, mais les droits d'accès sont enregistrés dans l'application. La protection serveur réelle viendra avec la migration vers D1 comme base principale.

## 🛰️ Console Super-utilisateur — kalanko.com/#/super

Vous êtes le **super-utilisateur** (propriétaire de la plateforme) : chaque école a son promoteur. La console vous donne une vue centralisée et des interventions à distance, via la base D1.

### Ce que vous voyez (rafraîchi toutes les 30 s)
Chaque application installée se déclare automatiquement et bat un **heartbeat toutes les 60 s** (quand elle est en ligne) : école, promoteur, contact, effectifs (élèves, personnel, classes), **version de l'application**, dernier contact, statut **En ligne / Hors ligne**, présence d'une sauvegarde cloud ☁️.

### Interventions à distance (par école ou sur tout le groupe)
- **📢 Message** : bannière verte affichée sur l'application (avis, maintenance programmée…).
- **🛠️ Mode maintenance** : bannière rouge « Application en maintenance » (les données locales ne sont jamais touchées).
- **⬆️ Forcer la mise à jour** : l'application purge son cache PWA et se recharge avec la dernière version déployée. La console signale les écoles qui tournent avec une ancienne version (badge orange).
- **🗑️ Retirer** du registre.

> **Mises à jour de l'application** : elles sont déjà automatiques — chaque `git push` sur `main` redéploie kalanko.com, et chaque installation reçoit la nouvelle version à sa prochaine ouverture (service worker). « Forcer la mise à jour » sert à imposer le rechargement immédiat sans attendre.

### Configuration (une fois, ~5 min)
1. La liaison D1 nommée **`DB`** doit exister (voir ☁️ Sauvegarde Cloud, étapes 1-2).
2. **Workers & Pages → votre projet → Settings → Environment variables → Add** : nom **`ADMIN_KEY`**, valeur = votre clé secrète (ex. une longue phrase unique). Production et Preview. → redéploiement auto.
3. Ouvrez `https://kalanko.com/#/super` (lien « 🛰️ Console Super » sur l'écran de connexion), collez la clé : elle reste dans l'onglet uniquement.

> À savoir : « temps réel » = heartbeat toutes les 60 s et console rafraîchie toutes les 30 s (pas de flux instantané) ; une école hors ligne n'apparaît comme active qu'à sa reconnexion. Le registre conserve aussi la clé de sauvegarde cloud de chaque école, ce qui vous permettra de l'aider à distance (restauration) si elle vous la confie.

## 📜 Abonnement — essai 2 mois, contrat annuel renouvelable

### 💰 Tarifs
- **Abonnement : 360 000 FCFA par an**, soit **30 000 FCFA par mois**.
- **Formule au choix** du promoteur et du directeur : **annuelle** (360 000 FCFA) ou **mensuelle** (30 000 FCFA × 12 mois).
- **1ʳᵉ année uniquement** : **+ 100 000 FCFA** (une seule fois) pour l'**installation, la formation, les mises à jour et la personnalisation** — soit 460 000 FCFA la première année, puis 360 000 FCFA/an (ou 30 000 FCFA/mois) les années suivantes.
- Le contrat signé numériquement enregistre la formule choisie, le montant, le mode de paiement et la référence de transaction.
- **Dépôt des paiements : Orange Money ou Wave — +223 90 90 36 29** (même numéro pour les deux). Le numéro est affiché dans la modale de contrat ; le promoteur indique le nom de son école dans le motif et reporte la référence de la transaction.

Chaque école teste la plateforme **gratuitement pendant 2 mois** (dès sa création). Ensuite :

### Côté promoteur
- **Bannière de rappel** sur son interface dès **30 jours avant la fin** (essai ou abonnement).
- **Signature du contrat numérique** : bouton « 📜 Contrat & paiement » (bannière ou Paramètres → Abonnement) — contrat d'un an renouvelable, choix de la formule (annuelle 360 000 FCFA ou mensuelle 30 000 FCFA/mois), signature par nom complet, case d'acceptation, mode de paiement (Orange Money, Moov, espèces, virement), montant et référence. L'historique des paiements d'abonnement est conservé.
- **Après expiration : les données restent consultables** (élèves, notes, paiements, bulletins, exports…) mais la **saisie de nouveaux enregistrements est bloquée** (élèves, enseignants, notes, présences, encaissements, salaires, dépenses, emploi du temps, utilisateurs). Un message l'invite à renouveler.

### Côté super-utilisateur (console `#/super`)
- Nouvelle colonne **Abonnement** : essai (jours restants), actif (jusqu'au…), expiré.
- Bouton **💳** par école : **Activer / Renouveler 12 mois**, **Accorder 3 mois**, ou **Retirer l'accès payant** — appliqué sur l'application de l'école à son prochain contact (60 s max, en ligne).

### 👤 Comptes professionnels & multi-écoles (promoteur et directeur)
- Le promoteur **et le directeur** créent les comptes directement avec mot de passe (Paramètres → Utilisateurs, ou « 👤 Créer un accès » / « 🏫 Créer une école » dans Mes établissements) — connexion immédiate, sans code d'activation (l'invitation WhatsApp par code reste possible en laissant le mot de passe vide).
- À la création d'une école, case « ➕ Créer immédiatement un accès professionnel (directeur) » : le compte directeur est créé avec l'école, interface dédiée.
- **Choix de l'interface au moment de la création du compte** : une seule école cochée = interface dédiée à cette école ; plusieurs écoles cochées = toutes gérées sur la même interface (sélecteur d'établissement en haut de l'écran). Le nombre d'écoles n'est pas limité.
- Tarifs et dépôt (Orange Money / Wave — +223 90 90 36 29) affichés sur l'écran de connexion, dans les liens WhatsApp et dans le contrat.

### 🧹 Aucun compte de démonstration (v36)
Les comptes et écoles de démonstration ont été **supprimés définitivement** (promoteur/promoteur123, directeur/directeur123, etc.). Une migration automatique unique purge ces comptes (tant qu'ils gardent leur mot de passe par défaut) et les écoles de démonstration à la première ouverture. L'écran de connexion propose désormais **deux boutons : « 📝 S'inscrire »** (formulaire d'inscription envoyé sur WhatsApp) **et « 🔑 Se connecter »**. Une installation vierge affiche un formulaire « ⚙️ Première installation » pour créer le compte propriétaire.

### 📅 Échéanciers, bourses & recouvrement (v43)
- **Échéancier par classe** : bouton « 📅 » dans Classes → découpage de la scolarité en **tranches nommées** (montant + date limite + date de début facultative : un élève inscrit après cette date ne paie pas la tranche). Sans échéancier, le dû reste « frais mensuels × 9 ».
- **Suivi par élève** : section « Suivi des impayés » enrichie (dû à ce jour, prochaine échéance, statut 🟢 à jour / 🟠 en retard / 🔴 très en retard après 30 jours de dépassement).
- **Bourses et prises en charge** : dans la fiche de chaque élève (aucune / totale / partielle en % ou montant fixe + motif) — le dû est automatiquement réduit, un boursier total n'est jamais « en retard ».
- **Recouvrement WhatsApp** : relance individuelle et **relance groupée** avec détail des tranches et prochaine échéance ; **export CSV des impayés** pour le conseil d'administration.
- **Tableau de bord** : compteur d'élèves en retard + montant, lien direct vers les impayés.
- **Reçu enrichi** : cumul payé/reste + prochaine échéance imprimés sur chaque reçu. **Verrou anti-doublon** : confirmation obligatoire pour encaisser deux fois le même montant le même jour.
- **Structure pédagogique malienne** : niveaux Fondamental 1 (1ᵉʳ–6ᵉ an), Fondamental 2 (7ᵉ–9ᵉ an), Secondaire (10ᵉ–12ᵉ an) + examen final (DEF / BAC) pré-rempli selon le niveau ; les anciens niveaux (Primaire, Collège, Lycée) restent acceptés.
- **Correctif** : formulaire élève réparé (balise `<form>` manquante — l'enregistrement pouvait échouer silencieusement).

### 🎨 Design Pro & dashboard de monitoring (v44)
- **Nouveau système de design** : typographie unifiée, ombres et arrondis harmonisés, boutons et formulaires affinés, tableaux plus lisibles, focus clavier visible, en-tête et barre latérale modernisés.
- **Navigation groupée par domaine** : Pilotage · Vie scolaire · Finances · Personnel · Configuration (les rôles et accès restent inchangés).
- **Dashboard de monitoring type SaaS** : KPI avec **tendances** (recettes du mois vs mois précédent, nouvelles inscriptions, taux de présence 7 jours), carte **🩺 Santé de l'établissement** avec barres de progression (recouvrement, présence, impayés), nouveau graphique **💳 encaissements par mode de paiement** (espèces, Orange Money, Wave, Moov…), effectifs par classe, et **🛰️ Activité récente** (dernières actions de l'équipe, cloisonnées par école).

### 🛰️ Console Super — monitoring plateforme type SaaS (v45)
- **Télémétrie enrichie** : chaque école remonte désormais dans son heartbeat (60 s) ses **recettes du mois, impayés, nombre d'élèves en retard d'échéance et taux de présence sur 7 jours** (nouvelles colonnes D1 ajoutées automatiquement).
- **KPI plateforme** : écoles, en ligne maintenant, abonnements actifs / expirés, élèves (total), **recettes cumulées du mois toutes écoles**, écoles en version obsolète.
- **Carte 🩺 Santé de la plateforme** : barres de progression (écoles en ligne, abonnements payants, versions à jour, présence moyenne, écoles avec impayés).
- **Carte 🔔 Alertes à traiter** : écoles expirées ou expirant bientôt, versions obsolètes, maintenance active, écoles sans contact depuis plus de 24 h — avec boutons d'action directs (💳 Renouveler, 🧹 Réparer).
- **Registre enrichi et filtrable** : recherche (école, promoteur, téléphone), filtres (En ligne, Hors ligne, Actifs, Expirent bientôt, Expirés, Essai, Version obsolète, Maintenance), colonnes recettes/impayés et présence par école.
- Tous les outils existants sont conservés : message, maintenance globale ou ciblée, mise à jour forcée, réparation par école, gestion des abonnements, liens WhatsApp d'invitation.

### 📈 Croissance, rapport hebdo & suppression définitive (v46)
- **Graphique de croissance** dans la Console Super : un instantané (écoles, élèves, recettes du mois) est enregistré automatiquement **chaque jour** en base D1 ; deux courbes 30 jours (écoles actives, élèves) s'affichent dès le 2ᵉ jour.
- **📄 Rapport hebdomadaire** imprimable (bouton dans la console) : écoles totales/nouvelles/en ligne avec variations sur 7 jours, état des abonnements, recettes et impayés cumulés, top 5 écoles par recettes, liste des alertes.
- **🗑️ Suppression définitive d'une école** (bouton dans le registre, modale de confirmation irréversible) : 1) l'application de l'école efface toutes ses données locales à son prochain contact (60 s max si en ligne), 2) ses sauvegardes cloud sont purgées du serveur, 3) elle est retirée du registre. Un conseil : prévenir le promoteur (📢) et lui laisser le temps d'exporter ses données avant.

### 🔒 Correction suppression (v47)
- Après une suppression définitive, l'identifiant d'installation de l'école est effacé localement et son marqueur d'interdiction reste en place sur le serveur : l'ancienne installation ne peut plus se réinscrire au registre, même en se reconnectant. Une reconnexion crée une école entièrement nouvelle (vide).

### 🧪 Données de test (v49)
Page cachée `#/seed` (tapez `kalanko.com/#/seed` dans la barre d'adresse, en étant connecté comme promoteur ou directeur) : remplit l'établissement actif avec un jeu de test réaliste — 9 classes (1ère à 9e année, DEF en 9e), 8 matières, 10 enseignants, 108 élèves, échéanciers en 3 tranches avec paiements du 2e trimestre (à jour, partiels, en retard), bourses et emplois du temps complets (5 jours × 4 créneaux par classe). Remplace les données pédagogiques existantes de l'école (avec confirmation) ; n'apparaît nulle part dans la navigation.
- v50 : le générateur `#/seed` couvre désormais tout : notes (T1 complet pour les bulletins, T2 en cours), conduite, présences des 12 derniers jours, personnel administratif, salaires de novembre (quelques-uns restés dus) et décaissements.

### 📥 Import facilité (v51)
- **Élèves** : en plus du fichier CSV, nouvelle option « coller directement depuis Excel » (sélectionnez vos cellules → Ctrl+C → collez dans la zone de l'import → Aperçu → Importer).
- **Enseignants** : nouvel import CSV complet (bouton ⬆️ Importer) avec modèle téléchargeable, collage depuis Excel et aperçu avant validation. Un enseignant déjà présent (même nom, accents ignorés) est mis à jour sans doublon.

### 🎓 Passage d'année scolaire & confidentialité (v52)
- **Nouvelle année scolaire** (Paramètres → « 🎓 Nouvelle année scolaire » ou `kalanko.com/#/annee`) : montée automatique de chaque classe vers la suivante, diplômés de fin de cycle (statut « Diplômé », exclus des effectifs actifs), redoublement général possible classe par classe. Archive cloud + téléchargement JSON de l'année avant validation ; totaux payés archivés dans la fiche de chaque élève ; notes, présences, paiements et conduite réinitialisés ; année, périodes et échéanciers décalés d'un an automatiquement. Réservé au promoteur et au directeur.
- **Correction** : la page `#/seed` était bien déployée mais non chargée par `index.html` — corrigé (elle fonctionne désormais en ligne).
- **Politique de confidentialité** : nouvelle page `confidentialite.html` (données d'élèves mineurs, stockage local + cloud, droits, contact), liée en bas de l'écran de connexion.

### 📶 Mode hors ligne fiable (v53)
- **Correction majeure** : la mise à jour automatique détruisait le cache et le service worker à chaque nouvelle version — l'application ne s'ouvrait plus sans connexion jusqu'à une longue re-visite en ligne. La mise à jour se fait maintenant proprement par le service worker (cache remplacé à l'activation, rien de détruit manuellement).
- **Stratégie « cache d'abord »** : l'application s'ouvre instantanément depuis le cache, même sans réseau ; les mises à jour se téléchargent en arrière-plan et s'appliquent au rechargement suivant.
- **Bandeau « Hors ligne »** : rappel discret que l'app fonctionne et que les données se synchroniseront au retour du réseau.
- La toute première ouverture d'un poste doit se faire en ligne (installation du cache) ; ensuite le hors ligne est total.

### 🔔 Alertes à traiter (v54)
- **Correction** : le service worker mettait en cache les réponses de l'API — après une action (réparer, message, maintenance…), la console Super rechargeait d'anciennes données en cache et les alertes semblaient figées. L'API est désormais exclue du cache : tout affichage est frais du serveur.
- Le bouton « 🧹 Réparer » n'apparaît plus sur l'alerte « version obsolète » (réparer n'efface que message/maintenance/mise à jour) : c'est « ⬆️ Mettre à jour » qui est proposé, et l'alerte version indique qu'elle disparaît dès que l'école se reconnecte (60 s).

### 🧭 Fiabilité générale (v55)
- **Correction** : la liste des matières affichait « coef. undefined » pour les matières créées sans coefficient (données de démonstration). Le générateur de données de test attribue maintenant des coefficients réalistes à chaque matière, et l'affichage retombe sur 1 par défaut pour les données plus anciennes.
- **Audit complet** : les 16 vues de l'application ont été rendues automatiquement avec des données réelles (aucun « undefined », aucun « NaN », aucune exception), tous les boutons ont un gestionnaire, et tous les scripts chargés par `index.html` sont bien mis en cache par le service worker.

### 📶 Lancement hors ligne réparé (v56)
- **Correction majeure** : l'application installée (icône sur le bureau) ne s'ouvrait plus sans connexion (« Ce site est inaccessible — ERR_FAILED »). Cause : la PWA démarrait sur `/index.html`, une adresse que Cloudflare redirige automatiquement vers `/`, et cette redirection faisait échouer silencieusement la mise en cache hors ligne.
- L'application démarre maintenant directement sur `/` (aucune redirection), le pré-cachage tolère un fichier en échec sans se vider entièrement, et en dernier recours le service worker sert toujours la page d'accueil depuis le cache.
- **À faire une fois en ligne** : ouvrir l'application, recharger 2 fois (vérifier « Version v56 » en bas de l'écran de connexion), puis tester en coupant le Wi-Fi : l'icône du bureau doit maintenant ouvrir l'application normalement. Si l'icône du bureau échoue encore une fois, la supprimer et la recréer depuis Chrome (menu ⋮ → Installer l'application).

### 🧭 Portails clarifiés (v57)
- **Portail Super Admin (`#/admin`)** recentré sur son rôle d'**installation** : créer une école, créer le premier accès, dossier structuré, config Google (une seule fois). Les compteurs « Recettes globales » et « Solde consolidé » ont été retirés : ils étaient calculés sur les données locales du navigateur et affichaient des chiffres faux ou vides dès qu'une école s'était connectée depuis un autre poste. Un renvoi vers la Console Super (chiffres cloud en direct) les remplace.
- **Écran de connexion** : une seule entrée discrète, « 🛰️ Console Super ». Le Portail Super Admin reste accessible par `kalanko.com/#/admin` et depuis le bouton « 🛡️ Installation » de la Console.
- **ID client Google** : le formulaire refuse désormais une valeur qui ne se termine pas par `.apps.googleusercontent.com` (évite les erreurs de collage, notamment de coller le fichier « client secret » complet).
- **Rappel sécurité** : seul l'ID client Google est utilisé par l'application. Le fichier « client secret » téléchargé de la console Google ne doit jamais être collé dans l'application ni partagé ; il peut être supprimé après avoir copié l'ID client.

### 🧪 Mode démonstration Kariba sur l'écran de connexion (v72)
- **Le bouton démo est de retour** (il avait été retiré lors de la refonte de l'écran de connexion) : « 🧪 Charger l'école de démonstration (Kariba) » efface toutes les données locales de l'appareil (après confirmation) puis crée l'école fictive complète — 9 classes, 8 matières, 10 enseignants, ~108 élèves, notes, présences, paiements, salaires — avec un abonnement de 12 mois.
- **Compte démo sans Google** : la connexion se fait directement via le bouton (le compte `demo` n'a pas besoin d'un vrai compte Google). Après une déconnexion, un bouton « 🎯 Entrer dans l'école de démonstration » réapparaît sur l'écran de connexion tant que les données démo existent sur l'appareil — sans rien effacer.
- **Pour repartir de zéro** : cliquez simplement « 🧪 Charger… » à nouveau — tout est recréé à l'identique (générateur déterministe).

### 📲 Relances WhatsApp : message personnalisable + historique (v71)
- **Message personnalisable** : Paramètres → « 📲 Relance WhatsApp des parents » — rédigez votre propre message avec les variables `{ecole}`, `{tuteur}`, `{eleve}`, `{classe}`, `{due}`, `{paye}`, `{reste}`, `{echeance}`, `{retard}` (cliquables pour insertion). Vide = message par défaut de Kalanko, inchangé.
- **Historique des relances** : chaque relance envoyée (individuelle ou groupée) est journalisée sur l'appareil (200 dernières) — date, élève, reste à payer, envoyé par qui. Bouton « 🕘 Historique des relances » dans Paiements → Suivi des impayés, avec le compteur « cette semaine ».
- **Relance groupée enrichie** : filtre par classe dans la fenêtre de relance groupée, et bouton « 📋 Copier tous les messages » pour coller tous les messages d'un coup (utile sur les appareils où l'ouverture de WhatsApp est lente).
- **Rappel** : WhatsApp n'autorise pas l'envoi automatique en masse ; chaque message est préparé et envoyé un par un depuis votre téléphone.

### 🔗 Registre des écoles : fin des doublons (v70)
- **Cause** : une école pré-enregistrée 🆕 (créée via l'assistant) dont l'installation réelle s'est faite **sans le lien du Kit** (ou avant) apparaissait deux fois dans le registre — la fiche 🆕 et la fiche réelle créée par l'appareil de l'école.
- **Fusion automatique (serveur)** : au premier contact réel d'une école, sa fiche 🆕 jumelle (jamais connectée, version « pending ») est retirée du registre, avec trace dans l'historique. Aucune donnée d'école n'est touchée.
- **Carte « 🔗 Doublons détectés » (Console)** : au-dessus des KPIs, la Console liste les paires fiche 🆕 + fiche réelle du même nom, avec un bouton « 🧹 Retirer le doublon » par paire. Les jumeaux 🆕 sont masqués du tableau pour éviter la confusion.
- **Compteurs corrigés** : « Écoles installées », « En ligne », recettes et élèves n comptent plus les fiches 🆕 non installées (elles ont leur propre carte « En attente d'installation »). Santé et alertes ignorent aussi les écoles jamais connectées.

### 🛰️ Console Super : pré-enregistrement, détail par école, déploiement (v69)
- **Assistant de création d'école (wizard 4 étapes)** : dans le Portail Super Admin (`#/admin`) et la Console Super (`#/super`, bouton « ➕ Nouvelle école ») — ① École (nom, région du Mali, type, année) → ② Google (passé si déjà configuré) → ③ Directeur (nom, email Google, téléphone) → ④ **Kit d'installation imprimable** (lien `kalanko.com/?inst=…`, email de connexion, instructions en 3 lignes).
- **Pré-enregistrement serveur** : l'école créée apparaît **immédiatement** dans la Console Super avec le badge 🆕, avant même sa première installation (version « pending », aucune donnée locale). Au premier contact de l'école réelle (même identifiant d'installation), le badge bascule automatiquement vers 🟢/⚪.
- **Liste des écoles enrichie** : colonnes triables (nom, abonnement, version, dernier contact), badge d'état prioritaire (🆕 pré-enregistrée · 🔴 maintenance · ⚫ expiré · 🟠 version périmée · 🟢 en ligne · ⚪ hors ligne), chip d'abonnement (essai Xj / actif X mois / expiré), cases à cocher + **actions groupées** (message, mise à jour, prolongation, retrait du registre) dans une barre flottante.
- **Panneau détail par école** (clic sur une ligne) : vue d'ensemble, abonnement, actions, historique des 10 dernières actions de l'admin sur cette école (nouvelle table D1 `admin_actions` — traçabilité de toutes les actions, y compris publications).
- **Zone d'alertes actionnable** : essai terminant sous 7 jours → bouton « Prolonger +1 mois » ; école périmée → « Mettre à jour » ; maintenance → « Réparer ».
- **Centre de déploiement (écran 🚀 Mises à jour)** : publication d'un release (version, notes de 500 caractères, ciblage : toutes / essais / actives / expirées / version antérieure à X) avec **nombre d'écoles impactées affiché avant validation**, barre de progression d'adoption (X/Y écoles à jour), historique des publications. Les `update_flag` ne sont poussés qu'aux écoles ciblées.
- **Côté école** : bandeau bleu « Mise à jour vX disponible — notes : … » avec bouton **Redémarrer** qui envoie l'accusé de réception (`release_ack`, sans clé admin) puis recharge. Le bouton « ⬆️ Forcer la mise à jour » reste disponible (toutes les écoles).
- **Sécurité inchangée** : toutes les nouvelles actions passent derrière `checkAdmin` (ADMIN_KEY), aucune action sensible en GET, l'école n'envoie jamais de clé.

### ✨ Interface premium & performance (v68)
- **Nouveau design system** : palette navy profond (#0B1F3A) + or (#C9A227), typographie **Manrope** (interface) et **Fraunces** (titres), espacements, rayons et ombres unifiés (`css/tokens.css`, `css/base.css`, `css/components.css`, `css/login.css`).
- **Écran de connexion refondu** : présentation en deux volets — présentation de l'app à gauche (fonctionnalités, drapeau 🇲🇱), carte de connexion translucide (glassmorphism) à droite. Boutons « Créer une école » et « Se connecter » inchangés dans leur fonctionnement.
- **Mode sombre automatique** : suit le réglage du téléphone/ordinateur (`prefers-color-scheme`).
- **Accessibilité** : focus visible doré, `aria-label` sur les boutons icône, animations désactivées si « réduire les mouvements » est activé sur l'appareil.
- **Performance** : polices préconnectées, scripts critiques préchargés, cache service worker séparé (shell / images), images recompressées en **WebP** (limite 80 Ko), helpers `U.virtualList`, `U.debounce`, `U.patch` disponibles pour les grandes listes.
- **Robustesse** : si une page plante, un écran clair « Une erreur est survenue, rechargez » s'affiche au lieu d'une page blanche, avec trace dans le journal d'audit.

### 🔑 Connexion uniquement par Google (v58)
- **Écran « Se connecter »** : uniquement le bouton Google. La connexion par identifiant/mot de passe est retirée. Seuls les emails autorisés peuvent se connecter — les autres reçoivent un refus clair.
- **Qui autorise ?** Le promoteur ou le directeur crée chaque compte dans **Paramètres → Utilisateurs** : nom, **email Google (obligatoire)**, rôle (directeur, comptable, enseignant, surveillant), établissements. Modifier le rôle = ✏️ ; **révoquer l'accès = 🗑️** (suppression du compte).
- **Inscription « Créer une école »** : le compte promoteur/directeur est désormais lié à l'email Google renseigné (plus de mot de passe) — la connexion se fait ensuite avec Google.
- **Invitation WhatsApp** : le message indique désormais à l'utilisateur de se connecter avec son compte Google autorisé.
- **Attention** : les anciens comptes créés sans email Google (identifiant + mot de passe) ne peuvent plus se connecter. Le promoteur ouvre Paramètres → Utilisateurs → ✏️ et renseigne leur email Google pour les rendre à nouveau accessibles.
- La toute première activation de la connexion Google reste dans le Portail Super Admin (`kalanko.com/#/admin`), une seule fois ; l'écran de connexion propose le bouton d'activation quand elle n'est pas encore faite.

### 🧪 École de démonstration Kariba (v59 — retirée de l'interface en v67)
- **v67** : le bouton « Charger l'école de démonstration » a été retiré de l'écran de connexion (production propre). La fonction reste disponible uniquement pour les tests automatisés.
- **Nouveau bouton sur l'écran de connexion** : « 🧪 Charger l'école de démonstration (Kariba) ». Après confirmation explicite, il efface **toutes** les données de l'application sur l'appareil (écoles, comptes, données de test comme Djiguiya) puis charge l'école **Complexe Scolaire Kariba** (Badalabougou, Bamako) avec :
  - un **compte démo** « Compte Démo » (directeur, connexion immédiate sans mot de passe),
  - **toutes les données simulées** pour un vrai test visuel : 9 classes (1ʳᵉ → 9ᵉ avec DEF), 8 matières avec coefficients, 10 enseignants + personnel administratif, 108 élèves, notes T1 complètes et T2 en cours, bulletins, présences des 12 derniers jours, paiements avec échéanciers (à jour, retards, bourses), salaires, décaissements, emploi du temps complet.
  - Abonnement actif 12 mois (aucun bandeau d'essai pendant la démonstration).
- **À savoir** : l'effacement concerne l'appareil. Pour retirer les anciennes écoles du registre cloud (Console Super), utilisez 🗑️ dans la Console Super (prévenir le promoteur avec 📢 avant).

### 💵 Paiement des salaires avec signature numérique (v60)
- **Confirmation de paiement** : le bouton « ✅ Confirmer le paiement » remplace l'ancien paiement. Le payeur choisit la nature du versement — **Salaire mensuel** ou **Avance sur salaire** — et appose sa **signature numérique** en tapant ses nom et prénoms : horodatée et conservée dans les traces.
- **Note au bénéficiaire** : après confirmation, une note de paiement (montant, mois, mode, n° de reçu, signature) est prête à être envoyée sur **WhatsApp** au bénéficiaire (si son numéro est renseigné) ou copiée.
- **Traces** : chaque versement est enregistré dans l'**historique des salaires** (nature, signature ✍️, payeur) et dans le **journal d'audit** de l'école.
- **Bulletins de paie mensuels** : nouveau bouton « 📄 Bulletins de paie » — pour chaque membre payé ce mois : salaire de base, salaire versé, avances détaillées, total, reste à payer et signature numérique du payeur. Imprimable en un clic.
- Les **reçus** affichent désormais la nature du versement et le bloc de signature numérique horodaté.

### 🖼️ Logo de l'école et photos de profil (v61)
- **Logo de l'école (facultatif)** : Paramètres → Établissement → « 🖼️ Choisir un logo ». Il apparaît alors sur l'interface (barre du haut, à la place de 🎓) et sur **tous les documents** : bulletins scolaires, reçus de paiement, reçus de salaire, bulletins de paie, cartes scolaires. Sans logo, tout reste comme avant.
- **Photo de profil des utilisateurs (facultative)** : Paramètres → Utilisateurs → ✏️ → « 📷 Ajouter une photo ». L'avatar s'affiche dans la barre du haut et dans la liste des utilisateurs.
- **Photos des élèves** : déjà disponibles (Cartes scolaires → 📷), maintenant aussi valorisées par le logo sur les cartes.
- Les images sont automatiquement redimensionnées (logo 256 px, photos 200-240 px) pour ne pas alourdir le stockage local. Tout est facultatif : aucune image n'est obligatoire.

### 🔒 Sécurité de l'appareil (v62)
- **Fermeture automatique de session** : Paramètres → Sécurité → minutes d'inactivité (défaut 15, 0 = désactivé). Après ce délai sans souris/clavier, la session se ferme et l'écran de connexion réapparaît.
- **Code PIN actions sensibles** : Paramètres → Sécurité → « Définir un code PIN ». Une fois défini, **chaque suppression** (élève, enseignant, personnel, paiement, versement de salaire, utilisateur) demande le code PIN en plus de la confirmation. Stocké haché (SHA-256 + sel) sur l'appareil, jamais en clair. En cas d'oubli : Paramètres → Sécurité → Changer → PIN actuel incorrect 5 fois = réinitialisation possible.
- **Anti tentatives répétées** : 5 échecs consécutifs (connexion Google refusée, clé d'administration, déverrouillage) bloquent 5 minutes.
- **Chiffrement local (optionnel, fort)** : Paramètres → Sécurité → « 🔐 Activer ». Toutes les données stockées sur l'appareil (écoles, élèves, notes, paiements) sont chiffrées (AES-GCM, clé dérivée PBKDF2 150 000 itérations). La phrase secrète (8 caractères min.) est demandée à chaque nouvel onglet. ⚠️ **Sans la phrase secrète, les données sont définitivement irrécupérables** — notez-la sur papier et conservez-la en lieu sûr. La sauvegarde cloud reste la protection principale contre la panne de l'appareil.
- La Console Super reste protégée par la clé d'administration côté serveur (jamais stockée dans les données).

### 🔔 Notification de salaire dans l'application (v63)
- **Paiement d'un salaire** : si le bénéficiaire possède un compte dans l'application (rattaché à son profil enseignant dans Paramètres → Utilisateurs), la notification **arrive directement dans son compte** (cloche 🔔 dans la barre du haut) au lieu d'être envoyée sur WhatsApp.
- **Confirmation par le bénéficiaire** : il ouvre la cloche, voit le détail du versement (montant, mois, mode, reçu N°, payeur et sa signature) et appuie sur **« ✅ Confirmer la réception du paiement »**. Sa confirmation est horodatée et tracée dans le journal d'audit.
- **Reçu automatique** : la confirmation génère instantanément le **reçu de paiement** avec **les deux noms** — le payeur (avec sa signature numérique) et le bénéficiaire (avec la mention « Réception confirmée par… » datée).
- **Côté administration** : l'Historique des salaires affiche une colonne **Confirmation** — « ⏳ À confirmer » puis « ✅ » avec le nom de celui qui a confirmé.
- **Sans compte lié** (personnel sans compte utilisateur) : l'envoi de la note WhatsApp reste disponible comme avant. Astuce : liez chaque enseignant à son compte dans Paramètres → Utilisateurs (« Lier au profil enseignant ») pour activer la notification interne.

### 🔵 Bouton « Se connecter » Google sur tous les appareils (v64)
- **Avant** : l'ID client Google n'était enregistré que sur l'appareil où la configuration avait été faite — sur tout autre appareil (ou après réinitialisation), le bouton restait inactif et l'ID était redemandé.
- **Maintenant** : l'ID client est **enregistré sur le serveur** (une seule fois) et **toutes les installations le récupèrent automatiquement** au démarrage. Le bouton « Se connecter avec Google » fonctionne partout, sans reconfiguration.
- **Comment enregistrer** : Portail Super Admin (`kalanko.com/#/admin`) → formulaire de configuration → renseignez l'ID client, votre email Google propriétaire **et la clé d'administration (ADMIN_KEY)**. Un message confirme l'enregistrement sur le serveur.
- La configuration reste en **cache local** : le bouton fonctionne même hors ligne après une première connexion. Sans serveur joignable ni cache, un message clair explique l'activation unique sur `#/admin`.

### 👤 Compte propriétaire unique, reconnu partout (v65)
- **Votre email Google propriétaire est enregistré sur le serveur** en même temps que l'ID client (Portail Super Admin `#/admin`, avec la clé ADMIN_KEY).
- **Sur tous les appareils** : quand vous vous connectez avec ce compte Google, l'application vous reconnaît automatiquement comme **super-administrateur (promoteur)** — compte créé automatiquement au premier passage, rattaché à toutes les écoles, sans mot de passe (authentification Google uniquement).
- Les autres comptes (directeurs, comptables, enseignants) restent créés et autorisés école par école par les promoteurs/directeurs.

### 🗑️ Suppression définitive d'école réparée (v66)
- **Bug corrigé** : le clic sur « 🗑️ Supprimer définitivement » dans la Console Super échouait avec une erreur de base de données (« Erreur base de données… ») — les commandes serveur étaient envoyées dans un mauvais format à Cloudflare D1.
- **Vérifié par test automatisé contre le vrai code serveur** : l'école est retirée du registre, ses sauvegardes cloud purgées, et son application efface ses données locales au prochain contact sans jamais pouvoir se réinscrire.
