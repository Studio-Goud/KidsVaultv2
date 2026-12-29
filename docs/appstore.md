# Suri in de App Store, zonder Mac

Status: de bouwstraat staat klaar en is nog nooit gedraaid. Er is in dit project geen Mac, en een
iOS-app moet op een Mac gebouwd en ondertekend worden. Dat lost `.github/workflows/ios.yml` op: GitHub
huurt per minuut een Mac, bouwt daar het pakket, ondertekent het met een sleutel van Apple en stuurt
het naar App Store Connect. Wat jij nodig hebt is een Apple Developer-account, een API-sleutel en
een iPhone of iPad om het resultaat op te installeren. Dit bestand is het Apple-zusje van
`docs/store.md`, dat hetzelfde voor Google Play beschrijft.

## Hoe het werkt, en waarom zo

**Een Mac huren per bouw, niet per dag.** Het Android-pakket bouwt al op GitHub Actions
(`android.yml`). Dezelfde dienst verhuurt Macs: `runs-on: macos-26` is een Mac met macOS 26 en
Xcode 26, en dat is precies wat Apple sinds april 2026 eist (alles wat je uploadt moet met Xcode 26
en de iOS 26-SDK gebouwd zijn; `developer.apple.com/news/upcoming-requirements`). Een Mac in de cloud
huren en er zelf op inloggen kan ook, maar dan sta je op een Mac die je niet kent met Xcode-schermen
die je nooit eerder zag, en elke bouw is weer handwerk. Een script dat elke keer hetzelfde doet is
goedkoper en betrouwbaarder.

**Ondertekenen zonder certificaat te exporteren.** Normaal maak je op een Mac een certificaat en een
provisioning profile en zet je die als geheimen in de bouwstraat. Sinds Xcode 13 kan Xcode dat zelf,
met alleen een App Store Connect API-sleutel ("cloud signing", WWDC21 sessie 10204). De bouwstraat
geeft `xcodebuild` die sleutel mee (`-allowProvisioningUpdates -authenticationKeyPath …`) en Xcode
maakt het certificaat en het profiel op de Mac van GitHub, elke keer opnieuw. Er is dus één geheim,
en het is er een dat je in App Store Connect zelf kunt intrekken.

**Wat het kost.** Niets, zolang de repository openbaar is: GitHub rekent de standaard Macs niet aan
voor openbare repositories, en `Studio-Goud/KidsVaultv2` is openbaar (nagekeken 2026-12-02). Wordt
hij privé, dan kost een Mac-minuut $0,062 en een bouw van een kwartier tot twintig minuten (de stem
moet mee) ongeveer een euro. Codemagic (500 gratis Mac-minuten per maand) is het alternatief als
GitHub ooit niet bevalt; de stappen zijn dezelfde.

**Getoetst aan een tweede bron.** Op 2026-12-02 is deze route naast de gids van Superapp gelegd
("How to publish an app on the App Store without a Mac", oktober 2026). Die noemt dezelfde zes
wegen en dezelfde valkuil (Xcode 26 sinds 28 april 2026), en voegt drie dingen toe die hier zijn
verwerkt: de vraag over versleuteling staat nu in `Info.plist`, de API-toegang moet eerst door de
Account Holder worden aangevraagd, en Apple beoordeelt een app op richtlijn 4.2 (meer dan een
verpakte website). Dat laatste is voor Suri geen zorg: alles draait op het toestel, zonder
internet, met eigen tekeningen en geluid; er wordt geen website getoond.

## Wat er klaarligt

| Wat | Waar |
|---|---|
| App-ID `com.studiogoud.suri`, naam Suri, iOS 15 of hoger (StoreKit 2) | `ios/App/App.xcodeproj`, `capacitor.config.ts` |
| Versie: naam uit `package.json` (1.0.0), nummer per bouw (`100 + runnummer`) | `ios.yml` geeft ze aan `xcodebuild` mee |
| Icoon 1024 × 1024 en opstartscherm met Suri | `scripts/icons.mjs` → `Assets.xcassets` |
| Geen advertentie-SDK en geen trackingvraag meer in `Info.plist` | zie hieronder |
| De vraag over versleuteling al beantwoord (`ITSAppUsesNonExemptEncryption` = nee: alleen https) | `Info.plist` |
| Schermafbeeldingen voor iPhone 6,9" en iPad 13", Engels en Nederlands | `docs/store/appstore/` |
| Liggend en staand op telefoon en tablet | `Info.plist`, `UISupportedInterfaceOrientations` |
| Automatische bouw, ondertekening en upload | `.github/workflows/ios.yml` |
| Privacyverklaring, NL en EN | `privacy.html`, live op `https://kids-vaultv2.vercel.app/privacy.html` |
| Winkelteksten | `docs/store.md`, de Engelse als eerste taal (zie onder) |

**`Info.plist` was niet schoon.** Hij bevatte een `GADApplicationIdentifier` (de proef-app-ID van
Google AdMob) en een `NSUserTrackingUsageDescription` met de tekst "Hiermee kunnen we relevantere
advertenties tonen", allebei uit een sjabloon. Niets in de code gebruikte ze, maar Apple leest de
plist en zet een kinderapp met een advertentie-ID en een trackingtekst niet in de Kinderen-categorie
(richtlijn 1.3). Ze zijn op 2026-11-04 verwijderd, net als een dubbele sleutel en de eis `armv7`,
een processor die sinds iOS 11 niet meer bestaat (nu `arm64`).

## Wat nog van jou is

### 1. Het Apple Developer Program

Op <https://developer.apple.com/programs/enroll/>: $99 per jaar, met een Apple ID met tweestapsverificatie. Een
persoon schrijft zich in via de app *Apple Developer* op een iPhone of iPad (identiteitsbewijs,
een foto); een bedrijf via de website, met een D-U-N-S-nummer, en dat duurt langer. Toelating duurt
tot 48 uur. Met het account komen App Store Connect (de winkel) en *Certificates, Identifiers &
Profiles* (de sleutels) mee.

### 2. De API-sleutel

Eerst één keer: als Account Holder vraag je in App Store Connect toegang tot de API aan
(*Users and Access → Integrations → Request Access*). Apple bekijkt die aanvraag; dat kan een paar
dagen duren, dus doe dit meteen na de inschrijving. Daarna:

In App Store Connect: *Users and Access → Integrations → App Store Connect API → Team Keys →
Generate API Key*. Naam bijvoorbeeld "GitHub", rol **Admin** (cloud signing maakt certificaten aan,
en daar is App Manager niet genoeg voor). Download het `.p8`-bestand: dat kan **één keer**, bewaar
het op een plek die je niet kwijtraakt. Noteer de *Key ID* (bij de sleutel) en de *Issuer ID*
(bovenaan de pagina). Het *Team ID* staat op <https://developer.apple.com/account> onder
*Membership details*.

Dan in GitHub, bij de repository onder *Settings → Secrets and variables → Actions*, vier geheimen:

| Naam | Inhoud |
|---|---|
| `APPLE_API_KEY_BASE64` | de hele inhoud van `AuthKey_XXXXXXXXXX.p8`, geopend in Kladblok of TextEdit en geplakt, van `-----BEGIN PRIVATE KEY-----` tot en met `-----END PRIVATE KEY-----` (base64 van het bestand mag ook) |
| `APPLE_API_KEY_ID` | de Key ID, tien tekens |
| `APPLE_API_ISSUER_ID` | de Issuer ID, een UUID |
| `APPLE_TEAM_ID` | het Team ID, tien tekens |

### 3. De app aanmelden

In App Store Connect: *Apps → + → New App*. Platform iOS, naam **Suri: play and discover**, eerste
taal **English (U.S.)**, Bundle ID `com.studiogoud.suri`, SKU `suri`. Staat de Bundle ID niet in de
lijst, maak hem dan eerst aan op <https://developer.apple.com/account/resources/identifiers> (App
IDs → +, Explicit, geen capabilities). De bouwstraat kan dat ook zelf, maar het app-record in de
winkel maak je altijd met de hand.

### 4. Bouwen en naar TestFlight

**Eerst moet de bouwstraat op `main` staan.** GitHub laat de knop *Run workflow* alleen zien voor
een workflow die op de hoofdtak staat, en `ios.yml` staat nog alleen op de werktak. Na het
samenvoegen: GitHub → *Actions → iOS build → Run workflow*, met *upload* aangevinkt. Na een minuut of twintig
staat de bouw in App Store Connect onder *TestFlight*, en een kwartier later (Apple verwerkt hem) kun
je hem op je eigen iPhone of iPad installeren met de app *TestFlight*, door jezelf als interne
tester toe te voegen. Een tag als `v1.0.1` pushen bouwt en uploadt hetzelfde.

**De eerste bouw gaat waarschijnlijk niet in één keer goed.** Er is hier geen Mac om hem vooraf te
proberen; het script is geschreven uit de documentatie van Apple en GitHub en niet gedraaid. Wat je
dan kunt verwachten, van waarschijnlijk naar onwaarschijnlijk:

- *"No profiles for 'com.studiogoud.suri' were found"* of iets met *"cloud signing permission"*:
  de rol van de API-sleutel is geen Admin, of de Bundle ID bestaat nog niet. Zie 2 en 3.
- *"Your development team … does not support the Automatically Manage Signing"* of een fout bij
  het exporteren: de eerste cloud-ondertekening maakt een certificaat aan, en soms moet dat één
  keer bevestigd worden op <https://developer.apple.com/account/resources/certificates>.
- *`pod install`* dat faalt: `npx cap sync ios` haalt de Capacitor-pods op, en dat vraagt internet
  en een CocoaPods die bij de Mac van GitHub past. De foutmelding zegt dan welke.
- Een e-mail van Apple na de upload over een ontbrekend *privacy manifest* (ITMS-91053): de app
  zelf roept geen van de API's aan waarvoor zo'n manifest nodig is, en de Capacitor-pod heeft het
  zijne. Komt de mail toch, dan hoort er een `PrivacyInfo.xcprivacy` in `ios/App/App/` en in het
  Xcode-project, en dat is het enige stuk waarvoor je een Mac of een zorgvuldige hand in
  `project.pbxproj` nodig hebt.

Zet de foutmelding in een nieuwe sessie; het script is klein en de stappen zijn los van elkaar te
herstellen.

### 5. De winkelpagina

De teksten staan in `docs/store.md` en passen ook hier: naam tot 30 tekens, ondertitel tot 30
(gebruik de korte beschrijving, ingekort: *Games and stories, ages 2–8*), beschrijving tot 4000.
Engels (U.S.) is de eerste taal; Nederlands komt erbij als vertaling. Geen "leert", geen
"pedagogisch goedgekeurd" (CLAUDE.md, regels 3 en 4).

**Schermafbeeldingen.** Liggen klaar in `docs/store/appstore/`: zes per toestelklasse, staand, als JPEG,
in het Engels (`en-…`) en het Nederlands (`nl-…`), voor de iPhone met Dynamic Island, middelgroot scherm
(1206 × 2622; daar vroeg App Store Connect in december 2026 om, niet meer naar 6,9 inch) en de iPad
van 13 inch (2064 × 2752). De voorpagina, de Legpuzzel, Kiekeboe, Marsrover, de Kralenketting
en Planetarium, gemaakt uit de echte app met `node scripts/storeshots.mjs` (alles opnieuw op
2026-12-23). Apple maakt de kleinere maten
zelf uit deze. Sinds 2026-12-23 ook zes voor elk scherm van de iPhone Duo: buiten
(`…-duo-outer-…`, 1398 × 2034) en binnen (`…-duo-inner-…`, 2007 × 2853). Wie die uploadt, krijgt op
de winkelpagina een label dat de app voor de Duo gemaakt is; vanaf april 2027 zijn ze verplicht voor
apps met de SDK van iOS 27.1 of later (Apple, *Screenshot specifications*). Upload de Engelse bij English (U.S.) en de Nederlandse bij de Nederlandse vertaling.

**Categorie:** *Education*, met *Kids* als tweede. Vink **Made for Kids** aan en kies een
leeftijdsband; Apple kent *5 and under*, *6–8* en *9–11*, en je mag er één kiezen. Suri is voor
twee tot acht; *6–8* is de band waar de meeste dingen in vallen, *5 and under* de band die de
kleinste gebruikers beschermt. Een keuze voor jou; de app verandert er niet van.

**Leeftijdsclassificatie:** de vragenlijst levert *4+* op: geen geweld, niets angstaanjagends,
geen gokken, geen contact tussen gebruikers, geen ongefilterd internet. De meteoriet en de bacteriën
zijn getekend en rustig verteld; vul *geen* in, maar kijk ze zelf na.

**App Privacy:** *Data Not Collected*. Alles staat in `localStorage` op het toestel
(`src/util/storage.ts`); de foto's van Wikimedia Commons sturen niets over de gebruiker mee.

**Kinderen-categorie (richtlijn 1.3 en 5.1.4):** geen advertenties, geen analytics van derden, geen
links naar buiten en geen aankopen behalve achter een *ouderpoort*. Suri's ouderscherm zit achter
een zelfgekozen code, en dat is zo'n poort. De link naar de privacyverklaring staat achter die code.
Bij de review-vragen: *Does your app include third-party analytics? No. Third-party advertising?
No. Does it collect, transmit or share personal information? No.*

**Notities voor de reviewer:** schrijf dat de ouderomgeving achter een code zit die bij het eerste
gebruik wordt gekozen, en geef er een voor de reviewer. Zet erbij dat de app zonder account werkt
en dat niets de telefoon verlaat.

## De aankoop: €4,99, één keer

Besloten door de eigenaar op 2026-12-02 (`docs/decisions.md`): geen abonnement meer, maar één
aankoop van €4,99 / $4.99 die alles opent, voor altijd, met Family Sharing voor het hele gezin.
Zes dingen blijven altijd gratis: Kiekeboe, Vingerverf, Opgraving, Marktdag, Klokkijken en Suri en
de reuzentand, zodat elke leeftijd van twee tot acht iets heeft. Dat staat als `free` in
`src/platform/catalog.ts`; de rest heeft op de voorpagina een slotje en zegt bij een tik alleen
"Deze staat nog dicht. Kies er een zonder slotje." Geen prijs, geen winkelknop, geen "vraag het je
ouders" voor het kind (regel 2, richtlijn 1.3). Kopen gebeurt op het ouderscherm, achter de code;
dat is de ouderpoort die Apple voor een kinderapp eist.

**Hoe het gebouwd is.** Een eigen Capacitor-plug-in in `native/suri-store/` (StoreKit 2, ongeveer
honderd regels Swift), als npm-pakket gekoppeld (`"suri-store": "file:native/suri-store"`), zodat
`npx cap sync ios` hem zelf als pod `SuriStore` in de Podfile zet en `SuriStorePlugin` registreert.
Geen RevenueCat of andere dienst: StoreKit 2 praat alleen met Apple en controleert de aankoop op het
toestel zelf (regel 1). De app-kant is `src/platform/store.ts`, het enige bestand dat van de aankoop
weet. iOS 15 is daardoor het minimum (Podfile en Xcode-project), want daar begint StoreKit 2. In de
browser en op Android is er geen plug-in en staat alles open; Google Play Billing komt later.

**Wat jij in App Store Connect doet, één keer:**

1. **Agreements, Tax, and Banking**: de *Paid Apps Agreement* moet getekend zijn en een bankrekening
   en belastinggegevens ingevuld. Zonder dat verschijnt het product niet, ook niet in TestFlight.
2. In de app Suri: **Monetization → In-App Purchases → +**.
   - Type: **Non-Consumable**.
   - Reference Name: **Suri compleet** (alleen voor jou, niemand ziet het).
   - Product ID: **`com.studiogoud.suri.full`**. Precies zo: de Swift en de app zoeken op deze
     naam, en een Product ID kan nooit meer veranderen of opnieuw gebruikt worden.
3. **Availability**: alle landen waar de app staat.
4. **Price Schedule**: basisland Nederland, **€4,99**. Kijk daarna bij *All Prices and Currencies*
   of de Verenigde Staten op **$4.99** staan; zo niet, zet dat land met de hand op $4.99. De app
   toont altijd de prijs die Apple teruggeeft, in de munt van de ouder, nooit een getal uit de code.
5. **Family Sharing: aan** (*Turn On*). Kan later niet meer uit.
6. **App Store Localization**, twee talen:
   - English (U.S.): Display Name **Everything in Suri**, Description **Opens everything in Suri,
     once and for good.**
   - Dutch: Display Name **Alles in Suri**, Description **Zet alles in Suri open, voor altijd.**
     (De beschrijving mag hoogstens 45 tekens zijn.)
7. **Review Information**: een schermafbeelding van het ouderscherm met de knop *Alles openen voor
   €4,99* (een iPhone-schermafbeelding uit TestFlight), en in de notitie voor de reviewer: "The
   purchase is on the parent screen (For grown-ups). On first opening it asks you to choose a
   four-digit code; any code works. Ten activities, at least one in every kind, are always free; the rest show a padlock."
8. **De eerste keer gaat de aankoop samen met een app-versie de review in.** Op de pagina van de
   versie, onder *In-App Purchases and Subscriptions*, het product aanvinken voordat je de versie
   instuurt. Daarna kan het los.

**Geen promotieplaatje bij de aankoop.** Laat *Promotional Image* bij de aankoop leeg. Apple stuurde build 116 op
28 december 2026 terug omdat daar het icoon van de app stond (richtlijn 2.3.2). Het is alleen nodig als de aankoop
los in de App Store wordt getoond, en dan moet het een eigen beeld zijn. `scripts/asc-submit.mjs` haalt het weg. Zolang de
aankoop in een teruggestuurde inzending zit, laat Apple er niets aan wijzigen; het script trekt die daarom eerst in en
zet app en aankoop samen in een nieuwe.

**Testen in TestFlight.** Aankopen in TestFlight zijn gratis: ze lopen via Apple's sandbox, je koopt
met je eigen Apple ID en er wordt niets afgeschreven. Wat je nagaat op een iPhone:

- Een dicht kaartje zegt de zin en opent niets; de zes gratis openen gewoon.
- Ouderscherm: de knop toont de prijs uit de App Store; kopen geeft "Alles is open. Dank je wel." en
  op de voorpagina zijn de slotjes weg, ook na de app helemaal sluiten, en ook in vliegtuigmodus.
- App wissen en opnieuw installeren: meestal weer open zodra de app start, omdat StoreKit 2 de
  aankoop zelf ophaalt; anders na *Aankoop herstellen*.
- Een tweede toestel met dezelfde Apple ID, of iemand uit het gezin: opent zonder te kopen zodra
  de app start (de app vraagt Apple bij elke start).

Een sandbox-aankoop in TestFlight geldt alleen in TestFlight; de echte versie in de winkel begint
weer dicht. Dat is Apple, niet de app.

## Wat nog niet klopt

- De bouwstraat heeft nooit gedraaid; zie 4. De eerste run is de test.
- Het pakket heeft op geen echte iPhone gedraaid. Eerste keer openen: het opstartscherm, of er iets
  onder de notch of de balk onderaan valt (`safeArea()` leest `env(safe-area-inset-*)`, dat de
  WKWebView op iOS wel doorgeeft), of het geluid speelt zonder dat je eerst de stille schakelaar om
  moet zetten, en of het trillen werkt.
- De aankoop is gebouwd maar nooit gecompileerd: er is hier geen Mac, en de Swift in
  `native/suri-store` wordt pas op GitHub Actions gebouwd. De eerste run is ook daarvoor de test.
