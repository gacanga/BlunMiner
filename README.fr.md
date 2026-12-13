# BlunMiner — mineur GPU pour Blokun (BLUN)

*English version: [README.md](README.md).*

BlunMiner est un mineur **solo** pour [Blokun](https://blokun.org) (BLUN) sur cartes **NVIDIA**.
Il embarque un nœud Blokun sans interface (le code officiel de la chaîne, github.com/lumenluz/blokun)
qui se synchronise par les relais Nostr de Blokun : pas de pool, pas de port à ouvrir, **0 % de frais**.
Chaque bloc, y compris les nôtres, passe exactement par la même validation que dans l'application officielle.

- Algorithme : Argon2id, 4 Mio, t = 1, p = 1 (preuve de travail Blokun). 50 BLUN par bloc, un bloc toutes les 10 min environ.
- Un seul moteur GPU pour toutes les cartes, aucun kit CUDA à installer : seul le pilote NVIDIA est nécessaire.
- Windows 10/11 x64, Linux x64 (glibc 2.28+), HiveOS.

Téléchargements : https://github.com/gacanga/BlunMiner/releases/latest

| Paquet | Fichier |
|---|---|
| Windows | `BlunMiner-1.0.2-windows.zip` |
| Linux | `BlunMiner-1.0.2-linux.tar.gz` |
| HiveOS (custom miner) | `blunminer-1.0.2.tar.gz` |

## Cartes prises en charge

| Génération | Exemples | Noyaux |
|---|---|---|
| Blackwell | RTX 5090, 5080, 5070 Ti, 5070, 5060 | sm_120 |
| Ada Lovelace | RTX 4090, 4080, 4070, 4060 | sm_89 |
| Hopper | H100 | sm_90 |
| Ampere | RTX 3090, 3080, 3070, 3060, A100 | sm_86 / sm_80 |
| Turing | RTX 2080, 2070, 2060, GTX 1660, 1650 | sm_75 |
| Volta | Titan V, V100 | sm_70 |
| Pascal | GTX 1080 Ti, 1080, 1070, 1060, P104-100, P106-100 | sm_61 |
| Maxwell | GTX 980, 970, 960 (non testé) | sm_50 |

Toute autre carte NVIDIA passe par le PTX compilé à la volée par le pilote.
Les cartes AMD et Intel ne sont pas prises en charge.

- Pilote NVIDIA : 525 ou plus récent (570 ou plus pour les RTX 50xx).
- Mémoire : 4 Mo par « lane » (hash en cours). Le mineur choisit le nombre de lanes tout seul
  (nombre de SM × 64, limité par la mémoire libre) ; 2 Go suffisent pour démarrer.
- Mesuré : environ 37 kH/s sur une P104-100 (classe GTX 1070). Argon2 dépend surtout de la mémoire :
  un overclock mémoire aide plus que le cœur.

## Démarrage rapide

### Windows
1. Décompresser `BlunMiner-1.0.2-windows.zip` (par exemple dans `C:\BlunMiner`).
2. Facultatif : lancer `test_gpus.bat` (contrôle des cartes en quelques secondes).
3. Lancer `blunminer.bat`. Au premier démarrage, le portefeuille du mineur est créé.
4. **Lancer `show_words.bat` et recopier les 9 mots sur papier.** Sans eux, les BLUN minés sont perdus.

### Linux
```
tar xzf BlunMiner-1.0.2-linux.tar.gz
cd BlunMiner-1.0.2-linux
./test_gpus.sh      # facultatif
./blunminer.sh      # minage (Ctrl+C pour arrêter)
./words.sh          # les 9 mots de secours : à recopier sur papier
```

### HiveOS
1. Flight sheet : *Coin* = BLUN (à créer), *Wallet* = n'importe quel nom (non utilisé),
   *Pool* = « Configure in miner », *Miner* = **Custom**, puis *Setup Miner Config* :
   - *Installation URL* : `https://github.com/gacanga/BlunMiner/releases/download/v1.0.2/blunminer-1.0.2.tar.gz`
   - *Miner name* : rempli depuis l'URL (`blunminer`)
   - *Hash algorithm* : `argon2id`
   - *Wallet and worker template* / *Pool URL* : n'importe quelle valeur (minage solo par Nostr)
   - *Extra config arguments* (facultatif), un réglage par ligne : `gpus = 0,1` / `lanes = 1024`
2. Appliquer la flight sheet. Le portefeuille est créé dans `/hive-config/blunminer` (il survit aux mises à jour).
3. **Dans le terminal HiveOS : `/hive/miners/custom/blunminer/words.sh`, puis recopier les 9 mots.**

Le hashrate, les températures, les ventilateurs et les blocs (A = blocs sur la chaîne principale,
R = blocs orphelins) remontent dans le tableau de bord HiveOS.

## Le portefeuille du mineur (important)

Blokun utilise des signatures post-quantiques W-OTS+ : **une adresse ne peut signer qu'une seule fois**.
C'est pourquoi le mineur a son propre portefeuille et envoie chaque récompense sur une **nouvelle adresse**
(index 0, 1, 2…). Il saute toute adresse qui a déjà reçu quelque chose.

- On ne peut pas miner vers une adresse fixe de l'application avec BlunMiner, et c'est voulu.
- Pour dépenser : restaurer les 9 mots dans l'application officielle Blokun (blokun.org), puis envoyer
  **tous les BLUN en un seul paiement** vers votre portefeuille principal. N'utilisez pas les mots du
  mineur comme portefeuille de réception au quotidien.
- Les récompenses de bloc sont dépensables après 100 confirmations (environ 17 heures).
- Le fichier `wallet/wallet.json` (HiveOS : `/hive-config/blunminer/wallet.json`) contient la clé du
  portefeuille **non chiffrée** : ne le partagez jamais, protégez la machine.
- `restore_wallet.bat` / `restore_wallet.sh` remplace le portefeuille du mineur par un portefeuille
  restauré depuis 9 mots (l'ancien est gardé en `wallet.json.bak-<date>`).
- `balance.bat` / `balance.sh` affiche le solde d'après la copie locale de la chaîne.

## Réglages (`config.txt`)

| Clé | Défaut | Rôle |
|---|---|---|
| `gpus` | `all` | cartes utilisées, numéros nvidia-smi : `0,1,3` |
| `lanes` | `auto` | hashes en cours par carte (4 Mo chacun) |
| `wpb` | `2` | warps par bloc CUDA (1 à 4) |
| `engine-args` | — | options du moteur, ex. `--chunk 512 --prio lo` pour partager une carte avec un autre mineur |
| `wallet-dir`, `data-dir`, `log-dir` | `wallet`, `data`, `logs` | dossiers |

Les mêmes options existent en ligne de commande (`--gpus 0,1`) et en variables d'environnement (`BLUN_GPUS=0,1`).
`bench.bat` / `bench.sh` mesure le hashrate pendant 60 s (arrêter le mineur avant).

## Fichiers produits
- `logs/blunminer.log` : journal ; `logs/found.log` : blocs trouvés.
- `data/status.json` : état (hashrate par carte, hauteur, réseau) réécrit toutes les 10 s.
- `data/blocks/` : copie locale de la chaîne (peut être supprimée, elle se resynchronise).

## Questions
- **Aucun bloc ?** C'est du minage solo : un bloc toutes les 10 minutes pour tout le réseau. Votre part
  du réseau s'affiche dans le journal chaque minute.
- **L'antivirus bloque `blun_gpu.exe` ?** Exécutable non signé : comparer son empreinte avec le
  `SHA256SUMS.txt` de la release et ajouter une exception si besoin.
- **Erreur `libcuda.so.1 not found` / `nvcuda.dll not found`** : le pilote NVIDIA n'est pas installé.
- **0 H/s pendant quelques minutes au démarrage, `waiting for sync` dans le journal ?** Normal depuis la
  1.0.1 : le mineur ne mine qu'une fois sa chaîne à la hauteur annoncée par les relais, et se met en pause
  s'il prend plus de 3 blocs de retard. Vérifier que `chain synced: height X` correspond aux autres nœuds.
- **« % of the network » énorme et hauteur inférieure au reste du réseau ?** Le mineur est sur une branche
  à part (possible en 1.0.0 si le téléchargement s'arrêtait au démarrage) : ces blocs ne compteront pas.
  Passer en 1.0.2 et relancer : le mineur rejoint seul la vraie chaîne (supprimer `data/blocks/` reste possible).
- **Hauteur bloquée pendant la première synchro en 1.0.1 (par exemple à 130 ou 216) ?** Corrigé en 1.0.2 : une
  longue branche à part publiée sur les relais et la limite de 500 événements des relais pouvaient arrêter le
  téléchargement pour de bon. Passer en 1.0.2.

## Compilation
Voir [BUILD.md](BUILD.md) : NVRTC compile les noyaux, Zig construit le moteur Windows et Linux,
`tools/make_packages.sh` fabrique les archives.

## Licence / crédits
BlunMiner : licence Apache 2.0 (`LICENSE`, `NOTICE`). Inclus dans les paquets : code de la chaîne Blokun
(MIT, lumenluz/blokun commit a8c50dc), cryptographie noble (MIT, Paul Miller), Node.js (MIT et autres,
voir `node/LICENSE`). Détails dans `THIRD_PARTY_NOTICES.md`.
