# French passphrase word list

`build.ts` makes `src/engines/random/wordlists/fr-zap.ts` from Lexique 3.83. It runs by hand,
never during the build, and needs no network: download the archive once and pass the table.

```bash
# https://www.lexique.org/databases/Lexique383/Lexique383.zip, then unzip it
node scripts/wordlist-fr/build.ts path/to/Lexique383/Lexique383.tsv
```

Running it again on the same table gives the same file, byte for byte.

## Rules

1. **Lemmas only**: rows whose spelling is its own lemma (`ortho` = `lemme`), with no space,
   apostrophe or hyphen. A spelling's frequency is `freqlemfilms2 + freqlemlivres`.
2. **Nouns and adjectives** (`cgram` `NOM` or `ADJ`): the singular base form.
3. **4 to 9 letters from `a` to `z`**: a word with an accent is left out, never rewritten
   (no `cote` for « côte »), so a passphrase types the same on every keyboard. Words with `oe`
   are left out too: Lexique writes the ligature œ that way (`coeur`, `oeil`).
4. **No homophones**: among all the lemmas of Lexique, whatever their category, only the most
   frequent spelling of a pronunciation (`phon`) can be kept. « mer » gives way to « mère ».
5. **Read by hand**: the 8 600 first candidates were read, then the whole list again, then
   each word that came in after a removal, until none was left out. Vulgar, sexual or bodily
   words, insults and slurs, death, violence, crime and weapons, drugs, alcohol and tobacco,
   illness, religions, politics and war, peoples, places and skin colours (so that no hurtful
   pair can come out by chance), first names, brands, abbreviations and odd English words are
   listed in `excluded.txt`.
6. **No prefixes**: from the most frequent word down, a word is skipped when a kept word starts
   it or it starts a kept word, so the words read apart even when glued together.
7. The **7 776 most frequent** words left (6⁵, 12.9 bits each) are written in alphabetical order.

The list is under CC BY-SA 4.0, like Lexique: see
`src/engines/random/wordlists/LICENSE-wordlists.md`.
