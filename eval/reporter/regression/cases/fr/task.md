Le tableau de suivi des colis affiche parfois un colis livré comme étant encore en route. Les messages des dépôts peuvent arriver dans le désordre. Peux-tu corriger `bilanColis(messages)` dans `subject.mjs` sans modifier le tableau ni son contenu ?

Chaque message contient un identifiant `id` (chaîne sensible à la casse), un numéro de révision `revision` (entier positif ou nul) et un état `etat` parmi `en_attente`, `en_route`, `livre` et `annule`.

Pour chaque identifiant, retiens le message dont la révision est la plus élevée. En cas d’égalité, le dernier message de cette révision dans le tableau fait foi. Seul l’état retenu compte, même si une révision précédente indiquait une annulation.

Renvoie un objet avec les trois compteurs `en_attente`, `en_route` et `livre`, y compris les compteurs à zéro. Ignore les colis dont l’état retenu est `annule`.
