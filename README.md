# Rummi Duo

Rummikub met z'n tweeën, elk op je eigen gsm. Volgens de officiële spelregels, het spel wordt
bewaard zodat je altijd verder kunt spelen, en de app houdt bij wie hoeveel spellen won.

## Wat zit erin

- **Officiële regels**: 106 tegels (2× 1–13 in 4 kleuren + 2 jokers), 14 tegels per speler,
  wie de hoogste tegel trekt begint, groepen (3–4 dezelfde getallen in verschillende kleuren) en
  reeksen (3+ opeenvolgende getallen in één kleur, 13 en 1 sluiten niet aan), openingszet van
  minstens 30 punten met alleen je eigen tegels, daarna vrij schuiven met alle rijen op tafel,
  jokers (ook terugwinnen door ze te vervangen), een tegel trekken als je niet kunt of wilt
  spelen, en de officiële puntentelling (joker op je rek = 30).
- **Pot leeg**: kan niemand nog spelen, dan wint het laagste rek.
- **Tijdslimiet per beurt** bij elk nieuw spel te kiezen: 30, 60 of 90 seconden, of geen limiet.
  Ben je niet op tijd klaar, dan gaan je tegels terug en trek je een tegel.
- **Verder spelen wanneer je wilt**: elke zet wordt meteen opgeslagen. Een half afgewerkte beurt
  wordt ook op je gsm bewaard.
- **Statistieken**: gewonnen spellen, winstpercentage, totaal aantal punten, beste score,
  reeks overwinningen en de laatste spellen.
- **Op één toestel** spelen kan ook (gsm doorgeven), handig om te proberen.

## Alleen tegen de computer

Op het startscherm: **Tegen computer**. Kies een niveau en een tijdslimiet:

- **Makkelijk**: de computer legt alleen nieuwe rijen uit zijn eigen rek.
- **Normaal**: legt ook losse tegels aan bij rijen op tafel.
- **Moeilijk**: schuift de hele tafel om om zoveel mogelijk tegels kwijt te raken, zoals een
  ervaren speler.

De computer volgt dezelfde officiële regels (ook de openingszet van 30 punten). Deze spellen en
hun statistieken staan alleen op je eigen gsm en tellen niet mee in de duo-scores. Een spel tegen
de computer stoort een lopend spel met je partner niet. De slimheid van de computer zit in `ai.js`.

## Zo speel je

**Slepen:** sleep een tegel met je vinger naar een rij op tafel om hem erbij te leggen, naar een
lege plek op de tafel voor een nieuwe rij, of terug naar je rek.
**Tikken** kan ook: tik tegels aan (ze schuiven omhoog) en sleep er één van, dan gaan ze allemaal
mee. **Tik twee keer** op een tegel in een groen kader (een groep of reeks die je kunt leggen)
om het hele kader in één keer te selecteren en mee te slepen. Of tik op **+** achter een rij, op **+ Nieuwe rij** of op **↩ Terug naar rek**.
Rijen worden automatisch in de juiste volgorde gezet; ongeldige rijen krijgen een rode rand.
Druk op **Klaar** om je beurt te beëindigen, of **Trek tegel** als je niets legt.
**Terugzetten** zet alles terug zoals bij het begin van je beurt.

## Meldingen als het jouw beurt is

Een web-app kan zelf geen meldingen sturen als ze gesloten is. Daarvoor gebruikt Rummi Duo de
gratis app **ntfy** (Android en iPhone, geen account nodig).

1. Installeer **ntfy** uit de Play Store of App Store.
2. In Rummi Duo: **Instellingen (tandwiel) → Meldingen aanzetten**. Je krijgt een code.
3. In ntfy: tik op **+**, plak de code bij *Topic*, laat de server op *ntfy.sh* staan en tik
   **Subscribe**.
4. Tik in Rummi Duo op **Testmelding**.

Elk van jullie doet dit op de eigen gsm. Is de app open, dan trilt je gsm ook en staat er
"● Jouw beurt" in de titel.

## Eenmalig instellen (± 5 minuten)

De twee gsm's praten met elkaar via een gratis Firebase Realtime Database van Google.

1. Ga naar <https://console.firebase.google.com> en maak een project aan (Google Analytics mag uit).
2. Kies **Build → Realtime Database → Create database**, kies een locatie in Europa
   (bv. `europe-west1`) en start in **locked mode**.
3. Open het tabblad **Rules**, vervang alles door onderstaande regels en klik **Publish**:

   ```json
   {
     "rules": {
       "rummikub": {
         "$duo": {
           ".read": true,
           ".write": true,
           ".validate": "$duo.length >= 6"
         }
       }
     }
   }
   ```

   Zo kan alleen wie jullie duo-code (8 tekens) kent bij jullie spel, en kan niemand een lijst
   van alle spellen opvragen.
4. Klik op het tandwiel → **Project settings** → onderaan het icoon **&lt;/&gt;** (Web app) →
   geef een naam en klik **Register app**.
5. Kopieer het blok `const firebaseConfig = { … }` (de regel met `databaseURL` moet erin staan).
6. Deze configuratie staat al ingebouwd bovenaan `index.html`. Open de app (https://elsjespers.github.io/rummiduo/) en maak jullie duo aan.
7. Ga naar **Instellingen → Link delen** en stuur de link naar je partner. Die opent hem en
   kiest wie hij of zij is. Klaar!

**Tip:** wil je het plakken overslaan, vul dan de configuratie in bovenaan `index.html`
(`window.RUMMI_FIREBASE = { … }`). Dan volstaat de duo-code.

## Online zetten via GitHub Pages

De app staat in de repository `elsjespers/rummiduo` en GitHub Pages zet die gratis online op
**https://elsjespers.github.io/rummiduo/**. Ze staat volledig los van TimeAura, FinAura en DayAura.

1. Ga naar github.com/elsjespers/rummiduo → **Settings** → **Pages** (menu links).
2. Bij *Build and deployment*: *Source* = **Deploy from a branch**, *Branch* = **main** en
   **/ (root)**, klik **Save**.
3. Wacht 1 à 2 minuten (tabblad **Actions** toont een groen vinkje als het klaar is).
4. Open **https://elsjespers.github.io/rummiduo/** op je gsm.

Een aanpassing aan de app staat na het opslaan in `main` binnen enkele minuten online.

## Goed om te weten

- Het gratis Firebase-plan (Spark) is ruim voldoende: een spel is maar enkele kilobytes.
- De tegels van allebei staan in dezelfde database. Wie de technische kant induikt, zou de
  tegels van de ander kunnen zien. Tussen partners gaan we uit van goed vertrouwen. 😉
- Een spel stoppen via **Spel stoppen** telt niet mee in de statistieken.
- `rules.js` bevat alle spelregels, `index.html` de app.
