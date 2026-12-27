<div align="center">

<img src="docs/icon.png" width="128" height="128" alt="Icône Péremption">

# Péremption

**Une date de péremption pour chaque téléchargement Chrome.**<br>
À l'échéance, le fichier part à la corbeille du Mac.

[![Télécharger](https://img.shields.io/github/v/release/Cocosg09/peremption?label=T%C3%A9l%C3%A9charger&style=for-the-badge&color=e5372b&logo=googlechrome&logoColor=white)](https://github.com/Cocosg09/peremption/releases/latest)

<img src="docs/hero.svg" width="100%" alt="La fenêtre qui demande combien de temps garder les fichiers téléchargés">

</div>

---

## Installation

Il faut Google Chrome et macOS 15 ou plus récent.

1. Télécharge le `.zip` de la [dernière version](https://github.com/Cocosg09/peremption/releases/latest) et décompresse-le dans un dossier que tu gardes : Chrome charge l'extension depuis cet emplacement.
2. Ouvre `chrome://extensions` et active le **Mode développeur**, en haut à droite.
3. Clique sur **Charger l'extension non empaquetée** et choisis le dossier `peremption`.
4. Une page d'accueil s'ouvre : copie la commande affichée, colle-la dans le Terminal, puis clique sur **Vérifier**.

L'étape 4 installe le relais vers la corbeille, à laquelle Chrome ne donne pas accès. Sans lui, les fichiers expirés sont conservés.

## Utilisation

- À la fin d'un téléchargement, choisis une durée : 1 heure, 1 jour, 1 semaine, 1 mois, un nombre de jours (60 maximum) ou toujours.
- Sans réponse, le fichier est conservé.
- L'icône de l'extension permet de changer une durée et de trier les anciens téléchargements.

## Limites

- Chrome doit être ouvert. Sinon, le fichier part à la corbeille au lancement suivant.
- Un fichier déplacé ou renommé n'est plus suivi.
- Si l'historique des téléchargements est effacé, les fichiers concernés sont signalés et restent à supprimer à la main.

## Confidentialité

Rien n'est collecté ni envoyé : les dates restent dans Chrome, sur ton Mac.

| Autorisation | Pourquoi |
| :-- | :-- |
| `downloads` | Savoir quand un téléchargement se termine et où il se trouve |
| `storage` | Retenir les durées choisies |
| `alarms` | Vérifier les échéances toutes les 5 minutes |
| `notifications` | Prévenir avant et après la mise à la corbeille |
| `nativeMessaging` | Parler au relais `corbeille.pl` |

## Désinstallation

Supprime l'extension dans `chrome://extensions`, puis le relais, installé par [installer-corbeille.sh](installer-corbeille.sh) :

```bash
curl -fsSL https://raw.githubusercontent.com/Cocosg09/peremption/v1.2.0/installer-corbeille.sh | bash -s -- --desinstaller
```

## Licence

[MIT](LICENSE)
