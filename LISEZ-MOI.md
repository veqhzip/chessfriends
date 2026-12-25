# ChessFriends : mise en ligne

L'appli marche déjà en **mode test local** : ouvre `index.html` via un petit serveur et choisis Marty, Hugo ou Kylian (un onglet par joueur).
Pour jouer pour de vrai entre téléphones, il faut **Firebase** (comptes Google + temps réel) et **GitHub Pages** (hébergement), comme pour TeamTask. Compte environ 15 minutes.

## 1. Créer le projet Firebase
1. Va sur https://console.firebase.google.com et clique sur **Créer un projet**. Nomme-le `chessfriends`. Google Analytics n'est pas utile.
2. Ouvre **Authentication**, puis **Commencer**. Dans **Google**, active-le, choisis ton e-mail d'assistance et clique sur **Enregistrer**.
3. Ouvre **Firestore Database** et clique sur **Créer une base de données**. Choisis l'emplacement `eur3 (europe-west)` et le **mode production**.
4. Dans Firestore, ouvre l'onglet **Règles**. Remplace tout par le contenu du fichier `firestore.rules`, puis clique sur **Publier**.
5. Clique sur ⚙️ **Paramètres du projet**. Dans **Vos applications**, clique sur l'icône **</>** (Web) et nomme l'appli `ChessFriends`, sans Hosting.
6. Copie les valeurs affichées (`apiKey`, `authDomain`…) dans le fichier `js/config.js`.

> Ces clés ne sont pas secrètes : c'est normal qu'elles soient visibles. Ce sont les règles de l'étape 4 qui protègent les données.

## 2. Mettre en ligne sur GitHub Pages
1. Sur https://github.com, crée un dépôt **public** nommé `chessfriends`.
2. Clique sur **Add file**, puis **Upload files**, et dépose le contenu du dossier, en 3 envois (GitHub accepte 100 fichiers maximum par envoi) :
   - **Envoi 1** : tout sauf le dossier `pieces`.
   - **Envoi 2** : dans `pieces`, les dossiers `staunty`, `cardinal`, `california`, `maestro`, `cburnett` et `merida`.
   - **Envoi 3** : dans `pieces`, les dossiers `alpha`, `chessnut`, `fantasy`, `horsey`, `anarcandy` et `pixel`.

   Vérifie que les dossiers gardent bien leur chemin : `pieces/staunty/wK.svg`, et pas `staunty/wK.svg` tout seul.
3. Ouvre **Settings**, puis **Pages**. Dans **Source**, choisis **Deploy from a branch**, la branche `main` et le dossier `/ (root)`, puis clique sur **Save**.
4. Après 1 à 2 minutes, l'adresse s'affiche : `https://TON-PSEUDO.github.io/chessfriends/`.

## 3. Autoriser l'adresse dans Firebase
Dans Firebase, ouvre **Authentication**, puis **Paramètres** et **Domaines autorisés**. Clique sur **Ajouter un domaine** et indique `TON-PSEUDO.github.io`.

## 4. Installer sur le téléphone
- **iPhone** : ouvre l'adresse dans **Safari** et connecte-toi avec Google. Touche **Partager**, puis **Sur l'écran d'accueil**.
- **Android** : ouvre l'adresse dans **Chrome** et connecte-toi. Ouvre le menu ⋮ et choisis **Installer l'application**.

Conseil : connecte-toi d'abord dans le navigateur, puis installe l'icône.

## 5. Jouer avec un pote
Ton pote ouvre l'adresse, se connecte et choisit son pseudo. Ensuite, l'un de vous tape le **code ami** de l'autre dans **Ajouter un pote**. Les parties lancées apparaissent directement dans le menu de l'autre.

## Mettre à jour l'appli
Remplace les fichiers modifiés sur GitHub (**Add file**, puis **Upload files**). Les téléphones récupèrent la nouvelle version à la prochaine ouverture.

## Crédits et licences
- Moteur d'analyse : Stockfish 18 (GPL v3), dans le dossier `engine/`.
- Règles des échecs : chess.js (BSD-2).
- Pièces : jeux libres de Lichess. Staunty, Cardinal, Maestro, California, Horsey et Anarcandy sont sous CC BY-NC-SA 4.0 (usage non commercial). Classique (cburnett) et Merida sont sous GPL. Pixel est sous AGPL. Chessnut est sous Apache 2.0. Fantasy est sous MIT. Alpha est gratuit pour un usage personnel. ChessFriends est un projet entre amis, non commercial, ce qui respecte ces licences.

## Mise en ligne (important)
Une seule commande : `sh tools/deploy.sh "ce qui change"`. Elle lance tous les tests (`tools/check.sh`), augmente la version, génère `sw.js`, envoie sur GitHub et vérifie le site.
Si un test échoue, rien n'est mis en ligne. Sur un nouvel ordinateur, activer aussi le contrôle des envois directs : `git config core.hooksPath tools/hooks`.
