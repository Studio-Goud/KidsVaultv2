# Suri — de opdracht

Dit bestand is bedoeld om aan het begin van een nieuwe sessie te plakken. Het zegt wat Suri moet
worden, waar het nu staat, en wat er als eerste aan de beurt is. De vaste werkregels staan in
`CLAUDE.md` en worden vanzelf ingelezen; de redenering achter elke grote keuze staat in
`docs/decisions.md`.

---

## Wat Suri moet zijn

Een plek waar een kind van twee tot acht iets gaat doen dat het de moeite waard vindt, en waar een
ouder na een maand nog steeds weet waarom hij ervoor betaalt.

Dat is één zin, maar er zitten drie beloftes in die elkaar in de weg kunnen zitten:

**Voor het kind: het moet leuk zijn zonder trucjes.** Geen reeks die je kwijtraakt, geen dagelijkse
beloning, geen muntjes, geen "nog één level". Wat een kind terugbrengt moet zijn dat het de vorige
keer leuk was. Dat is een hogere lat dan de markt aanlegt, en het is met opzet de lat.

**Voor de ouder: gemoedsrust, geen content.** Wat een ouder koopt is dat hij de telefoon kan
weggeven zonder erbij te hoeven zitten: geen reclame, geen aankopen, een tijd die afloopt, en
kunnen zien wat zijn kind oefent. Het aantal spellen wint die verkoop niet — het voorkomt alleen
dat hij verloren gaat.

**Voor allebei: eerlijkheid is de marketing.** De sterkste zin op de hele voorpagina is "we zeggen
wat we niet weten". Elke claim in deze app moet waar zijn, en waar hij niet hard te maken is moet
dat erbij staan. Dat is geen bescheidenheid maar positionering: het is precies wat de rest van dit
marktsegment niet doet.

### Wat het níét is

Geen schoolmethode. Geen leerlijn, geen niveaus die met een schooljaar te maken hebben, geen
voortgangsrapport dat doet alsof het iets meet. Geen verzameling minigames die om beurten om
aandacht vragen. En geen app die een kind ontgroeit: een tienjarige moet er nog iets vinden, want
een app die je ontgroeit is een opzegging met een datum erop.

### De vorm

Achttien dingen, in drie soorten, en dat onderscheid is bewust:

- **Spellen** — je doet iets en het lukt of het lukt nog niet.
- **Naslagwerken** — het Dierenboek, waar niets te winnen valt en je gewoon kunt kijken.
- **Ontdekreizen** — je stapt in, drukt op start, en je wordt meegenomen; bij elke halte vertelt
  Suri iets waar je op kunt doorvragen. Dit is het formaat dat de app onderscheidt en het is nog
  het minst uitgebouwd.

Eén gids door alles heen: Suri, een stokstaartje, dat ook de app is. Alles wat ertoe doet wordt
hardop gezegd, want een vierjarige leest niet.

---

## Waar het nu staat

Alles hieronder is nagelopen, niet aangenomen.

**De eerste keer openen** (2026-12-23, voor versie 1.1): Suri vraagt de leeftijd en de tijd per dag, en
geeft dan één ding om te spelen (`src/hub/welcome.ts`, regels in `src/platform/firststart.ts`). Nog niet
met echte kinderen of ouders getest, en niet in build 116.

**Zesendertig dingen, van jong naar oud:**

| | | leeftijd | |
|---|---|---|---|
| 1 | Opgraving | 2-8 | fossiel vrijleggen; heeft een aparte eenvoudige vorm voor 2-3 |
| 2 | Klankhuis | 2-8 | negen klankstaven en negen niveaus |
| 3 | Getijdenpoel | 2-7 | sorteren, en dan verandert de regel |
| 4 | Marktdag | 3-7 | uittellen en eerlijk delen |
| 5 | Nachtwacht | 3-8 | sterrenbeeld onthouden en terugtekenen |
| 6 | Dierenboek | 2-8 | 3744 echte dieren met echte foto's |
| 7 | Watermolen | 4-8 | geulen graven, water zoekt zijn weg |
| 8 | Letterbos | 4-7 | woorden bouwen, alleen hele woorden hardop |
| 9 | Het jaar rond | 4-8 | dagen, maanden, seizoenen, dag en nacht, in een levend landschap |
| 10 | Suri en de reuzentand | 4-8 | verhaalreis: 360 graden, van opa's kist tot de T. rex |
| 11 | Suri en het lichtje in de diepte | 4-8 | verhaalreis: met de duikboot van het rif tot de hengelaarsvis |
| 12 | Suri en de verloren satelliet | 4-8 | verhaalreis: met de raket langs de maan en Mars door de ringen van Saturnus |
| 13 | Suri heeft buikpijn | 4-8 | verhaalreis: piepklein mee met een hapje appel, tot de witte bloedcellen |
| 14 | De grote reis | 4-8 | ontdekreis: de zon tot Pluto |
| 15 | De diepzee | 4-8 | ontdekreis: de golven tot de Challengerdiepte |
| 16 | De tijd van de dino's | 4-8 | ontdekreis: boren door de tijd, van de mammoet tot de eerste dino |
| 17 | Het menselijk lichaam | 4-8 | ontdekreis: van je kruin tot je tenen |
| 18 | Van cel tot mens | 5-8 | verhaalreis: van de eerste cel tot jou, één lijf dat onder je vinger verandert |
| 19 | Planetarium | 4-8 | planeten ordenen en verkennen |
| 20 | Stuifzwam | 5-8 | vakjes tellen en een uitweg plannen |
| 21 | Rekenrijk | 5-8 | rekenen met spullen op tafel |
| 22 | Klokkijken | 5-8 | de wijzerplaat en de Nederlandse manier |
| 23 | Stroomkring | 6-8 | schakelingen die wel of niet branden |
| 24 | Moonshot | 6-8 | een raket in trappen bouwen |
| 25 | Wereldatlas | 6-8 | provincies, landen, vlaggen |
| 26 | Cloudhopper | 7-8 | luchtverkeersleiding; het oudste deel |

Vier spellen zijn er op 2026-12-02 bij gekomen: **Legpuzzel** (2-8), **Vormpuzzel** (3-8),
**Marsrover** (3-8), **Kralenketting** (3-7), **Zoek de twee** (2-7, memory) en **Weegschaal** (3-8), en op 3 december
**Schuifpuzzel**, **Spiegelvlinder**, **Doolhof** en **Torenbouwer**; zie `docs/decisions.md`. Daarmee
waren het er zesenveertig. Op 4 december kwamen er drie bij: **Stippen verbinden** (3-7),
**Opruimen** (2-6, sorteren op kleur, vorm en soort) en **Patroontrein** (3-7, patronen afmaken).
Nu zijn het er negenenveertig, achtendertig spellen. Alles vanaf Schuifpuzzel zit nog niet in de
build die bij Apple ligt; het gaat mee met versie 1.1.0.

Acht spellen zijn er op 2026-10-02 bij gekomen: **Kiekeboe** (2-5), **Vingerverf** (2-6),
**Trommelkring** (2-7), **Liedjesmaker** (2-8), **Postbode Suri** (3-7), **Rijmbos** (4-7),
**Schaduwspel** (4-8) en **Knikkerbaan** (5-8); zie `docs/decisions.md` van die dag.

Twee verhaalreizen zijn er op 2026-09-30 bij gekomen en horen tussen 13 en 14: **Suri en de
fietstocht** (4-8, verkeer: helm, bel, kijken, zebrapad, stoplicht, naar oma) en **Suri en het
donker** (4-8, een gevoel: bang in het donker, en wat helpt).

Suri en het donker is op 2026-12-23 opnieuw getekend, met de camera dicht op zijn gezicht als een zin over hem
gaat. Het is een proef voor de tekenstijl; de andere verhalen hebben hem nog niet.

Er is één proefverhaal dat niet bij de app hoort: **Noach en de ark** (`noach.html`, `src/story/noach*.ts`). Het
staat alleen op het web, niet op de plank en niet in de build voor iOS en Android; zie `docs/decisions.md`.

**Werkt en is nagelopen:** alle vijftien nieuwe spellen praten en dragen Suri in de hoek.
Opgraving, Klankhuis, Getijdenpoel en het Dierenboek hebben twee vormen, gekozen op de leeftijd die de ouder invult. De ontdekreis-motor
draagt vier reizen; een vijfde is een databestand. Het ouderscherm heeft een pincode, per kind
een tijdslimiet met de NJi-onderbouwing erbij, en vijftien vragen die vóór de code te lezen zijn.
De dagteller telt. De keuzes van de ouder bereiken de voorpagina: uitgevinkte onderwerpen zijn
weg, en wat nog te oud of al ontgroeid is staat in een eigen rij in plaats van te verdwijnen
(`shelf()` in `src/platform/catalog.ts`). 1876 checks groen, `npm run audit` 0 fouten over 49 schermen x 5 schermmaten.

**Wat er níét is, en wat dus niet beweerd mag worden:** geen pedagoog heeft hier ooit naar
gekeken. De aankoop van €4,99 is gebouwd maar nog niet met een echte aankoop beproefd. Er is geen service worker, dus
"offline" is "zolang de browser hem nog in zijn cache heeft".

---

## Wat er als eerste aan de beurt is

Bijgewerkt op 2026-12-02, aan het eind van een lange sessie die de app van "ligt op de plank" naar
TestFlight bracht. Begin een nieuwe sessie hier; alles wat daarvoor gebeurde staat in
`docs/decisions.md` (4 november tot 2 december) en hoeft niet opnieuw uitgezocht.

**Waar het staat (3 december 2026).** Versie 1.0 is op 3 december ingestuurd voor de keuring van de
App Store, met de aankoop *Suri compleet* (`com.studiogoud.suri.full`, non-consumable, Delen met gezin
aan) en de build van run 47061797048. De app heet in de winkel *Suri: Kids Games & Stories* (app-ID
6841910049, bundle `com.studiogoud.suri`). Teksten: `docs/appstore-text.md`; schermafbeeldingen en
header: `docs/store/appstore/` en `scripts/storeshots.mjs`; hulppagina:
`https://kids-vaultv2.vercel.app/support.html` (info@studio-goud.nl). `.github/workflows/ios.yml`
bouwt, tekent en uploadt; de eigenaar start hem met *Run workflow* (een sessie mag dat niet zelf).
Na `main` (1470c62f) noemt het ouderscherm geen vaste prijs meer; die wijziging zit nog niet in de
ingestuurde build, dus de eurolanden staan in App Store Connect op €4,99.

### 1. De keuring

**Stand op 23 december 2026.** Apple heeft versie 1.0 met build 114 afgewezen (2.1(a), de app crasht bij
het openen, iPad Air met iPadOS 27.3). Oorzaak: build 114 was de eerste met Xcode 27, en iOS 27 stopt
een app die met die SDK is gebouwd en geen *scene* heeft (Apple, TN3187). Build 115 heeft dezelfde
fout; niet indienen. De reparatie staat in `ios/App/App/AppDelegate.swift` en `Info.plist`, en de bouwstraat start de
app nu eerst in een iPad- en een iPhone-simulator (`scripts/ios-launch.sh`). Build 116 start daar op
iOS 27.2 en opende goed op de iPhone van de eigenaar. Hij is op 23 december om 20:54 UTC opnieuw
ingediend, samen met de aankoop, met de workflow *App Store submit*: **Waiting for Review**. De
winkelpagina bestaat alleen in het Engels; een Nederlandse kan later. De
DSA-handelaarsstatus stond begin december nog op *In Review* en houdt de app alleen uit de 27
EU-landen.

Wat hieronder staat is hoe het daar kwam.

Op 3 december om 12:17 zijn versie 1.0 (build 108) en de aankoop *Suri compleet* samen ingestuurd
("2 Items Submitted"); beide staan op *Waiting for Review*. Een eerdere inzending met alleen de app
is ingetrokken, omdat de eerste non-consumable met een app-versie mee moet.

Wat in App Store Connect staat: categorie Education; Made for Kids, leeftijdsband 6-8 (na
goedkeuring niet meer terug te draaien); leeftijd 4+; App Privacy *Data Not Collected*; de app
gratis in alle landen behalve China; *Suri compleet* $4.99 in de VS en €4,99 in alle eurolanden
(Frankrijk en Duitsland stonden automatisch op €5,99), Delen met gezin aan, naam en omschrijving in
het Engels en Nederlands; *Automatically release this version*.

Nog open: de *Paid Apps Agreement* en de bankrekening stonden op *Processing*. Zolang die niet
*Active* zijn, kan de aankoop niet verkocht worden en werkt hij mogelijk ook niet in de sandbox van
de keurder; wordt de app daarom afgekeurd, dan is de oplossing wachten tot de overeenkomst actief
is en opnieuw insturen, niet de code veranderen. Wordt hij om iets anders afgekeurd: lees de melding
in App Store Connect (*App Review*) letterlijk en los het per punt op. Contracten, bank- en
belastinggegevens vult de eigenaar zelf in; niets wordt ingestuurd zonder dat hij meekijkt.

### 2. Wat de eigenaar in TestFlight vindt

Hij test op een echte iPhone. Verzamel zijn punten per ronde, repareer ze samen, en laat hem dan
één keer bouwen in plaats van per punt.

### 3. Insturen voor de App Store

Winkelpagina (teksten in `docs/store.md`, Engels voorop; schermafbeeldingen in
`docs/store/appstore/`, opnieuw maken nu de voorpagina tegels is), leeftijdsband, App Privacy *Data
Not Collected*, notities voor de reviewer met een code. De aankoop gaat de eerste keer mee met de
versie. Eerst China uitvinken bij de landen.

### 4. De stem

Op 2 december is alles opgenomen wat de pratende pagina's zeggen: 1.029 Engelse regels door
Matilda en 2.527 Nederlandse door Ruth, waarvan 1.707 opnieuw zodat alles in één stem klinkt.
`render --dry` gaf daarna 0 te doen in beide talen. Verandert er een gesproken regel, neem dan op
(Engels eerst):

    NODE_USE_ENV_PROXY=1 ELEVENLABS_API_KEY=proxy-injected npm run voice -- render XrExE9yKIg1WjnnlVkGX --lang en
    NODE_USE_ENV_PROXY=1 ELEVENLABS_API_KEY=proxy-injected npm run voice -- render yO6w2xlECAQRFP6pX7Hw --kbps 32

In een cloudsessie op de omgeving *KidsVaultv2* zet de proxy de sleutel erop (hij moet het recht
Text to Speech hebben); `NODE_USE_ENV_PROXY=1` is nodig omdat Node's fetch de proxy anders
overslaat. Op een eigen machine staat de sleutel als `ELEVENLABS_API_KEY` in de omgeving, nooit
in een bestand of in het gesprek.

### 5. De Amerikaanse markt

Letterbos heeft een eigen Engelse ladder en de Wereldatlas begint in het Engels bij de staten
(2 december). Sinds 22 december toont een telefoon rechtop een deel van die kaart op dubbele
grootte, met het hele land klein erboven, en kijkt een test of er geen Britse spelling op het scherm
staat. Wat nog niet goed is: de Engelse woorden van Letterbos wachten op hun opname, en een regel in
*Suri en het donker* zegt nog "cosy"; die verandert als hij opnieuw wordt opgenomen.

### 6. Nieuwe spellen

De eigenaar wil uitbreiden met puzzels en dingen die iets oefenen. Op 2 december kwamen er vier bij
(zie hierboven), en daarna Zoek de twee en Weegschaal. Een nieuw spel volgt dezelfde brief: een model zonder browser met tests, de
eenvoudige vorm uit `who.ts` waar het kan, `debugState()` met `buttons`, Suri in de hoek, de hand uit
`coach.ts` voor de eerste stap, stil tenzij het om woorden gaat (regel 6), en aangesloten in de
catalogus, Vite, de voorpagina, de audit en de geluidslijst; daarna `npm run sfx` voor de geluiden.
Wat de plank nog mist: Ruimte en aarde heeft nog geen gratis ding (de zes gratis dingen zijn een
besluit van de eigenaar).

### Daarna

Google Play Billing voor Android (tot dan is op Android alles open) en een orthopedagoog die `docs/claims.md` doorneemt.

## Hoe je hier werkt

Staat in `CLAUDE.md`, maar de drie dingen die het vaakst misgaan:

1. **Draai `npm run audit` voordat je zegt dat een scherm werkt.** Unit tests zien niet dat twee
   dingen op dezelfde plek staan. De audit heeft in dit project al meer echte fouten gevonden dan
   alle andere controles samen.
2. **Open het ding in een browser en speel het.** Bijna elke fout die de gebruiker zelf vond, was
   zichtbaar op één screenshot en onzichtbaar voor elke test.
3. **Beweer niets wat je niet gecontroleerd hebt.** Dit project heeft een commit-geschiedenis vol
   zinnen als "nagelopen op 390x844" en die moeten allemaal waar zijn.
