# Passphrase word lists: sources and licences

The rest of Zap is under the MIT licence. The two word lists in this folder are data under
their own Creative Commons licence, given below. Everything else in this folder is MIT.

## `en-eff.ts`: English

- **Source**: "EFF's Long Wordlist", Electronic Frontier Foundation, 2016,
  <https://www.eff.org/dice>, file
  <https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt>
  (SHA-256 `addd35536511597a02fa0a9ff1e5284677b8883b83e986e43f15a3db996b903e`).
- **Licence**: Creative Commons Attribution 4.0 International (CC BY 4.0),
  <https://creativecommons.org/licenses/by/4.0/>, as stated on <https://www.eff.org/copyright>
  for the original material of the EFF website.
- **Changes**: the dice numbers are dropped, and the 4 words with a hyphen (`drop-down`,
  `felt-tip`, `t-shirt`, `yo-yo`) are left out: 7 772 words remain. Built by
  `scripts/wordlist-en/build.ts`.

## `fr-zap.ts`: French

- **Source**: Lexique 3.83, Boris New and Christophe Pallier, <http://www.lexique.org>, archive
  <https://www.lexique.org/databases/Lexique383/Lexique383.zip>
  (SHA-256 `8555c3b726ae74f83a1866f3690843f2b7e609b6270189cc5b1d5bac96c7d3ac`).
  References: New, Pallier, Brysbaert & Ferrand (2004), "Lexique 2: A New French Lexical
  Database", _Behavior Research Methods, Instruments, & Computers_ 36 (3), 516–524;
  New, Pallier, Ferrand & Matos (2001), "Une base de données lexicales du français contemporain
  sur internet : LEXIQUE", _L'Année Psychologique_ 101, 447–462.
- **Licence of the source**: Creative Commons Attribution-ShareAlike 4.0 International
  (CC BY-SA 4.0), as stated in `README-Lexique.txt` and `CC.BY.SA.txt` of the archive.
- **This list**: a selection of 7 776 words made by Zap from Lexique 3.83 (rules in
  `scripts/wordlist-fr/README.md`, words left out by hand in `scripts/wordlist-fr/excluded.txt`).
  As an adaptation, it is shared under the same licence, **CC BY-SA 4.0**,
  <https://creativecommons.org/licenses/by-sa/4.0/>. Lexique's authors do not endorse it.
