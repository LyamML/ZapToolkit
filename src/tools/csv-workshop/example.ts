/** Name of the example, in the summary and in the name of what is saved from it. */
export const EXAMPLE_NAME = 'commandes-exemple.csv';

/**
 * Orders of shops made up for Zap (spec § 2.9, question 16): French towns, amounts with a
 * decimal comma, addresses at example.com. It holds on purpose what the workshop finds:
 * two exact duplicates (1004, 1022), empty cells, spaces at the edge of « Nantes », a French
 * date among ISO ones, « à voir » among the amounts and one row too short (1027).
 */
const ROWS = [
  'n°;date;client;ville;montant;statut;e-mail',
  '1001;2026-03-02;Boulangerie Ortie;Nantes;84,90;payée;contact@ortie.example.com',
  '1002;2026-03-03;Atelier Pivoine;Lyon;1 480,00;payée;bonjour@pivoine.example.com',
  '1003;2026-03-05;Fleuriste Iris;Lille;615,30;en attente;iris@example.com',
  '1004;2026-03-04;Librairie Le Marque-Page; Nantes;56,00;payée;lire@marque-page.example.com',
  '1004;2026-03-04;Librairie Le Marque-Page; Nantes;56,00;payée;lire@marque-page.example.com',
  '1005;2026-03-07;Imprimerie Vélin;Bordeaux;388,75;payée;',
  '1006;2026-03-09;Fromagerie Caillé;Rennes;198,40;;fromages@caille.example.com',
  '1007;2026-03-10;Café des Tilleuls;Toulouse;131,90;payée;tilleuls@example.com',
  '1008;2026-03-12;Cordonnerie Talon;Lyon;35,00;payée;talon@example.com',
  '1009;15/03/2026;Boulangerie Ortie;Nantes;164,20;payée;contact@ortie.example.com',
  '1010;2026-03-16;Épicerie Sésame;Marseille;21,50;en attente;sesame@example.com',
  '1011;2026-03-17;Atelier Pivoine;Lyon;2 015,00;payée;bonjour@pivoine.example.com',
  '1012;2026-03-18;Garage Lumen;Toulouse;à voir;en attente;lumen@example.com',
  '1013;2026-03-19;Fleuriste Iris;Lille;92,10;payée;iris@example.com',
  '1014;2026-03-20;Imprimerie Vélin;Bordeaux;256,00;annulée;',
  '1015;2026-03-21;Fromagerie Caillé; Nantes ;48,60;payée;fromages@caille.example.com',
  '1016;2026-03-23;Café des Tilleuls;Toulouse;77,30;payée;tilleuls@example.com',
  '1017;2026-03-24;Librairie Le Marque-Page;Rennes;402,00;payée;lire@marque-page.example.com',
  '1018;2026-03-25;Cordonnerie Talon;;63,00;en attente;talon@example.com',
  '1019;2026-03-26;Épicerie Sésame;Marseille;12,00;payée;sesame@example.com',
  '1020;2026-03-27;Boulangerie Ortie;Nantes;110,40;payée;contact@ortie.example.com',
  '1021;2026-03-28;Atelier Brique;Strasbourg;1 230,00;payée;atelier@brique.example.com',
  '1022;2026-03-30;Garage Lumen;Toulouse;540,00;en attente;lumen@example.com',
  '1022;2026-03-30;Garage Lumen;Toulouse;540,00;en attente;lumen@example.com',
  '1023;2026-03-31;Fleuriste Iris;Lille;73,80;payée;iris@example.com',
  '1024;2026-04-01;Imprimerie Vélin;Bordeaux;;annulée;velin@example.com',
  '1025;2026-04-02;Atelier Pivoine;Lyon;640,00;payée;bonjour@pivoine.example.com',
  '1026;2026-04-03;Café des Tilleuls;Toulouse;95,10;payée;tilleuls@example.com',
  '1027;2026-04-04;Fromagerie Caillé;Rennes;221,90;payée',
  '1028;2026-04-06;Atelier Brique;Strasbourg;318,50;en attente;atelier@brique.example.com',
  '1029;2026-04-07;Boulangerie Ortie;Nantes;88,00;payée;contact@ortie.example.com',
  '1030;2026-04-08;Épicerie Sésame;Marseille;19,90;payée;sesame@example.com',
];

/** The example as a file would give it: Windows line breaks, as a spreadsheet writes them. */
export const EXAMPLE_CSV = `${ROWS.join('\r\n')}\r\n`;
