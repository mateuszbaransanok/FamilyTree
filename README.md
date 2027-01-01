# FamilyTree

**The site: https://mateuszbaransanok.github.io/FamilyTree/**

A family tree for the whole family, drawn as a real tree: the oldest generation at the trunk, the youngest in the crown. Everyone sees the same tree, and anyone allowed to edit can fix a date, add a child or a photo, or pin a grave on the map.

![The tree](docs/screenshots/tree.jpg)

- **Tree and cards:** click a person to see their dates, places and relatives; every name leads on to the next card.
- **Several files, one tree:** each branch of the family can keep its own Google Sheet. The site joins people found in more than one file and shows where the files disagree.
- **Map:** graves, homes and places of birth, with directions to the cemetery.
- **Statistics and a picture:** lifespans, generations and families compared; the tree saved as an image to print.
- **Phone and dark mode:** the same tree in the pocket, in light or dark.

| | |
|---|---|
| ![A person's card](docs/screenshots/card.jpg) | ![Editing: two files disagree](docs/screenshots/edit.jpg) |
| ![Map of graves and homes](docs/screenshots/map.jpg) | ![Family statistics](docs/screenshots/stats.jpg) |
| ![Dark mode](docs/screenshots/dark.jpg) | <img src="docs/screenshots/phone.jpg" alt="On a phone" width="45%"> |

The site is plain HTML/CSS/JS on GitHub Pages, with no server and no database:
the tree lives in Google Sheets on Drive. After signing in you choose one file or several, and the site shows them together. Rules and decisions: [docs/drive.md](docs/drive.md). The screenshots show invented sample data.

## Running it locally

```bash
npm start
```

Open http://localhost:5173 and sign in with Google. Building and checking the style also need `npm ci --ignore-scripts` once.

## Connecting to Google Drive

Done once, on the account of the person who runs the site. In [Google Cloud Console](https://console.cloud.google.com):

1. Create a new project.
2. In **APIs & Services > Library** enable **Google Drive API**, **Google Sheets API** and **Google Picker API**.
3. In **Google Auth Platform** (the consent screen) choose the type **External**, enter the site name and a contact address.
   In **Data access** add the scope `.../auth/drive.file`. For the trial period add the testers' addresses in **Audience**.
4. In **Clients** create a client of the type **Web application**. In **Authorized JavaScript origins** enter `http://localhost:5173`
   and the site address, e.g. `https://LOGIN.github.io` (without a path). Copy the **Client ID**.
5. In **Credentials** create an **API key**. Restrict it to **Google Drive API**, **Google Sheets API** and **Google Picker API**, and to the websites `http://localhost:5173/*`,
   `https://LOGIN.github.io/*` and `https://docs.google.com/*` (the file picker runs on the last one).
6. Put both in `js/config.js` as `googleClientId` and `googleApiKey`. They are public by design.
   The **Client secret** is not needed. Do not paste it anywhere.
7. In **Branding** enter `https://LOGIN.github.io/FamilyTree/about.html` as the home page and `https://LOGIN.github.io/FamilyTree/privacy.html` as the privacy policy.
   When the site starts to store or send anything new, update `privacy.html` in both languages.
8. Once the site is public, take `http://localhost:5173` out of the client and the key of the site, and use a separate client and key for working locally.
9. All sites of one GitHub account share the address `LOGIN.github.io` and the browser storage, so any of them could read the sign-in of this one. Do not publish others there, or give this site its own domain (**Settings > Pages > Custom domain**, then update steps 4, 5 and 7).
10. Once the trial succeeds, click **Publish app** in **Audience**.

## The site (GitHub Pages)

Push the repository to GitHub and choose **Settings > Pages > Source > GitHub Actions**.
Every push to `main` then checks the style, runs the tests, builds the site with `npm run build` and publishes it (`.github/workflows/publish.yml`).
Pull requests go through the same checks without publishing (`check.yml`). Once a month Dependabot proposes new versions of the packages and actions.
The repository holds only code. Do not add copies of trees or family photos to it.

## How it works

- **Sheet:** the `people` and `relationships` tabs can be read directly in Google, but the data should be changed only on the site. Photos and site data are in hidden tabs.
- **Excel:** the site opens only Google Sheets. Convert an `.xlsx` file first: open it in Google Sheets and choose File > Save as Google Sheets.
- **Sharing:** whoever has access to a file sees everything in it. In the sharing window a typed address joins the list of people, and the access is chosen for each file separately. Every choice goes to Google at once, after a confirmation. The invitation has the name of the file, and its text can be changed before it is sent. In files created here only the owner can share. The page address says nothing about files, so everyone picks the files once in the Google window. Requests for access are made and answered on Google's pages.
- **Who is who:** signing in is required. The browser remembers it after the tab is closed, until sign-out. Google gives access for an hour, and then one click renews it. The site looks for the account's address in the `email` column to know who you are. The tree shows everyone right away, the same for everyone. On a phone it starts closer, from you, so that the names can be read. If the address is missing, the first row of the menu asks who you are and writes it on your card. It can also be entered on the card while editing.
- **Several files:** select them together in the Google window, most conveniently from one folder. Files know nothing about each other: the site joins people with the same e-mail address, or with exactly the same first name, surname (the birth one, or the current one when it is missing) and date of birth or death, or with one relative in common when these data are the same. People who are only similar are named on the card. Every difference between the entries of one person is a conflict. Files are added and ordered in the "Files" dialog. The rest happens in edit mode (the button in the top right corner of the tree, one save for all people): choosing the files to save in, removing, and settling conflicting data. The order of files decides whose data is shown.
- **Map:** the button on the top bar shows the visible people: each at the first known place: burial (only the dead), residence, birth. A grave can also have exact coordinates. Other places are looked up by name in OpenStreetMap when the map opens. The map has three looks: standard, satellite with roads and names (Geoportal in Poland, Sentinel-2 elsewhere) and terrain (OpenTopoMap), a button that shows all pins, and a search for people and towns. While a place is typed, towns in Poland are suggested by Photon, from the same data. Only the names of places are sent, without people's names and, for a residence, without the street and the house number, and the browser remembers the results until sign-out. The next save of a tree also writes them to its sheet, so on other devices these places show at once.
- **Going back:** the back button of the browser returns to the previous place on the site: the view of the tree, the open card, the window with its choice and list (`js/app/visits.js`). It also works from card to card in edit mode. Once editing ends, its visits are gone and going back never leads into it.
- **Saving:** the site reads a fresh file first and only then adds the change to it. If someone has changed the same field, it asks.
- **Backup, undo and Excel:** in the Google sheet, in the File menu.

## Code

The site is made of ES modules and starts in `js/main.js`. Locally it runs without a build. For publishing, `build.mjs` joins the modules into one file, because fetching them one by one is slow on a phone.

| Directory | Role |
|---|---|
| `img/` | the logo: `logo.svg` for the site, `logo.png` for phones and the Google sign-in screen |
| `js/app/` | main screen: signing in, top bar, edit mode, help |
| `js/tree/` | layout of the timeline and the tree, hiding generations, panning and the background tree |
| `js/person/` | people: the card, search, editing, relationships, linking and conflicting data |
| `js/files/` | dialogs: files, new file, moving and copying people, sharing |
| `js/stats/` | family statistics: counting, comparing groups and charts |
| `js/picture/` | the picture of the tree to save or send |
| `js/map/` | map, setting the coordinates of a place and looking up addresses |
| `js/ui/` | shared parts: dialogs, fields, icons, avatar, photo cropping |
| `js/family/` | people and relationships: dates, surnames, kinship |
| `js/data/` | one tree from several files: matching people, merging, changes |
| `js/sheet/` | turning a tree into a sheet and back, column order |
| `js/google/` | signing in, Drive, Sheets and the file picker |
| `js/lib/` | small helpers: lists, texts, errors, the memory of the browser |
| `js/i18n/` | languages and the Polish dictionary |
| `js/vendor/` | the map library Leaflet, copied unchanged from its npm package |
| `js/early.js` | the theme, set before the first paint |
| `css/` | styles by part of the page. Spacing, sizes and colours are in `css/base.css` |

## Tests

```bash
npm test
```

The tests do not connect to Google. Requests to Drive and Sheets go to a fake.

Code style, checking and then fixing:

```bash
npm run lint
```

```bash
npm run format
```

## Language and appearance

- Everything in the code is in English: names, comments and texts. Polish translations live in the dictionary `js/i18n/pl.js`. `html` templates translate themselves, and a plain string has to be marked: `` tr`…` ``. `npm test` reports what is missing.
- When one English word needs several translations, its key carries a note after `|`, e.g. `cousin|female`. The note is never shown.
- Users see Polish by default. The choice of language is remembered by the browser.
- A new language: a file with a dictionary, entries in `js/i18n/i18n.js` and a flag in `js/app/preferences.js`.
- Dark mode colours are the `:root[data-theme='dark']` block in `css/base.css`. The site is light by default.
