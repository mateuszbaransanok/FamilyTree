# The tree in sheets on Google Drive: decisions

Status: built and checked by tests with a fake Google.

## The rule in short

- The tree lives in Google Sheets on the family's Drives. The site has no database of its own.
- Who views and who edits is decided by sharing the file in Google.
- Whoever can open a file sees everything in it. Someone who should see less does not get that file.
- After signing in you select files on Drive, one or several. The site shows them as one tree and lets you keep them in step.

## The file

- Tabs and headers are in English, lowercase with `_`.
- `people`: `id`, `email` (the person's Google account), `first_name`, `last_name`, `birth_name`, `sex`, `birth_date`, `birth_place`, `residence`, `death_date`, `burial_place`, `grave_gps` (the optional exact spot of the grave, e.g. `51.1079, 17.0385`), `note`. Only people, no relationships.
  A new sheet has all the columns from the start, even empty ones. Missing ones are reported and added on the first save from the site.
- Tabs have only the columns they need. A save cuts off empty ones on the right, but never a column with a header or data in it.
- Columns in the sheet are not frozen, but the first row with headers is.
- `relationships`: `person_id`, `relation`, `related_person_id`, `type`. It reads from the left: `5 parent 1` = person 5 is a parent of person 1.
  - `relation`: `parent` or `couple`. A child is the same relationship seen from the other side, so it has no name of its own.
  - `type` for `parent`: `biological` (default), `adoptive`, `foster`, `step`.
  - `type` for `couple`: `marriage` (default), `partner`, `divorced`, `separated`. `widowed` from older sheets is read as `marriage`: who is a widow shows from the deaths.
- There are at most two biological parents and any number of others. In the tree a child stands above the biological ones, and is a stepchild next to a stepparent.
- A sheet knows nothing about other sheets: it holds neither their names, nor addresses, nor numbers of people from other files.
- A person's ID is their number and the sheet. There is no second, hidden ID. The site does not reuse the number of a removed person.
- Photos: a portrait is a cropped 256×256 square, a photo of a grave is cropped to 3:2, up to 800 px wide. The site does not keep originals.
- Only the values from the drop-down lists are understood, with no synonyms.
- Hidden: `photos` and `app_data` (the layout version, the last used number, `saves`: random marks of the latest ten saves, and `places`: where the towns are on the map).
- A change that cannot be saved, such as one to a person someone else has just removed, can be left out. When nothing is left to save, the site says that nothing was saved.
- When no answer comes to a save, the site looks for its mark in the sheet. A mark that is there means that the save went through, so trying again adds nobody twice.
- `sex`: `male` or `female`. Dates: `1943-05-12`, or `1943-05` or `1943` when the rest is not known, or `ca. 1943` when the year is only rough (also typed as “ok.”, “około”, “about” or “~”). A death without a known date: `?` in `death_date`.
- While a place is typed, suggestions appear below the field (`js/map/place-field.js`), the same for every place, so a place of birth may be a hospital or a street too: chosen lately in this browser, already in the family, and towns in Poland from [Photon](https://photon.komoot.io), written in full, e.g. `Nowa Wieś, powiat rzeszowski, podkarpackie`. Only the town is sent there, without the street. The last row searches the whole map in Nominatim (`js/map/town-search.js`), also abroad, by Polish names. It asks only after a click, because the [rules of the OpenStreetMap search](https://operations.osmfoundation.org/policies/nominatim/) forbid searching while typing and allow at most one request per second for the whole site.
- Coordinates are never filled in from the name of a place. Without them, and for places other than graves, the map puts the pin in the town found by name, and the next save writes where that town is to `places` in `app_data`, so that nobody has to look it up again. Until then only the browser remembers it. Of a place of residence only the town is sent, without the street and the house number.
- The name of the sheet is the name of the tree. It is changed on Drive. Moving the file breaks nothing, but a shared folder also gives access to the tree.
- When saving, the site reads a fresh file and adds only my change to it. If someone has changed the same field, it asks.
- Photos are heavy, so a save and a refresh with the logo read them again only when they may have changed: when the marks in `saves` or the first three columns of `photos` are different than before (`readChanged` in `js/google/drive-files.js`). The first opening always reads everything.
- A weak point: just before sending, the site checks that the sheet has not changed since it was read, and otherwise starts again on a fresh one. If two people still save at exactly the same moment (between that check and the save), the last one wins. A photo replaced by hand in the same rows of the hidden tab is not noticed by the check, only after the page is refreshed. The earlier version can then be recovered from the version history on Drive, as long as Google keeps it.
- A backup is made in the sheet: File > Make a copy. Mistakes are undone there too (File > Version history), and an Excel file is downloaded there. The site has no history or export of its own, as they would repeat what Google provides.

## The version of the layout

- `format` in `app_data` is the layout version (`VERSION` in `js/sheet/tabs.js`). There are no migrations: columns are found by their headers, in any order.
- The site will not open a sheet from a newer version, nor write anything to it. This protects the sheet from a page that has not been refreshed. The other open files work.
- Raise the version only when a site that has not been refreshed would misread a new sheet.

## Manual changes in the sheet

- A new person: whatever is known in a free row, e.g. `first_name` and `last_name`, or just a `note` (the site shows someone without a name as unknown), and relationships by the numbers from `id`.
- Do not change existing `id` values, because photos and relationships point to them. Sorting rows changes nothing.
- An entry the site does not understand is not erased. It is shown in the "Files" dialog under that file, with the row number, and the rest of the tree works.
- Your own columns (e.g. `job`, `since`) and tabs stay, but are not visible on the site. Formulas turn into plain text on save.
- Do not change headers, because the site recognises columns by them. The sheet warns about it.
- Changes from the sheet appear on the site after a refresh.
- Hidden tabs are not secret: whoever has access to the sheet can unhide them.

## Combining files

1. "Open files from Drive" and select them all together. It is most convenient to keep them in one folder. The folder itself cannot be chosen, because Google would not give the site access to the files inside.
   The site checks each chosen file first. A sheet without the `people` tab, or without the `first_name` and `last_name` columns, does not join the list, and a dialog says what it lacks.
2. The site joins people with the same data by itself. The "Files" dialog does not show conflicts.
3. The files are drawn as one tree. The set and the sign-in are remembered in this browser (`localStorage`), until sign-out. Google's access lasts an hour and one click renews it.

The top bar has "Files", "Map", "Statistics", "Picture", search and the avatar. The avatar opens a menu: the signed-in person, whose row moves the tree to them, dark mode, language (a flag), the width of the page on a very wide screen, "Help" and "Sign out". Someone without a linked account points to themselves there (`js/app/who-am-i.js`): the address is written on the chosen card, at once or, while editing, together with the other changes. Someone who can only view is told whom to ask. When the account is linked, the avatar shows that person's photo or initials. When there is no room, only icons stay, and on a phone the windows move into the menu too, which is then under three lines. The bar below the tree gives up its names the same way (`js/ui/fit-bar.js`). Every feature has one place:

- **Files**: adding from Drive, creating, removing from the list, order (dragging or arrow keys), sharing, the sheet and entries to fix (the amber triangle). After the last file is removed, the first screen returns.
- **Closing a window:** a window to look at, or where every click works at once (map, statistics, picture, help, files, sharing, lists of problems), closes with the cross, and below has only actions. A form or a question has the cross too, and below it "Cancel" and the action. "Done" in a window always accepts a change. Escape closes them all.
- **The chart fills the screen:** `js/tree/shape.js` looks for the room between the cards with which the chart has the proportions of the free place, on sketches without lines and leaves. After the window changes, the chart is drawn again in the new shape, unless someone has zoomed in. The tree trembles under the mouse like the background (`js/tree/tremble.js`), and only the part around it is drawn again.
- **Generations:** a slider with two handles (`js/person/generation-slider.js`) chooses the oldest and the youngest generation shown. It is under “Range of generations” on the bottom bar and next to the scope in every window with the filter. People outside the range are cut out together with their lines before the chart is laid out, but the generations are counted in the whole family (`generationsOf` in `js/tree/lineage-cards.js`), so number 3 stays number 3, also in the statistics. The scope is counted after the cut: with the grandparents hidden, the relatives of a marked person no longer include their cousins (`relativesIn` in `js/person/scope.js`). The generations of the marked people cannot be hidden: the handles stop there, and marking someone hidden widens the range (`rangeWith`). The choice survives a change of the view and of the scope, and a refresh. It ends with a click on the logo or finding someone hidden.
- **Width of the page:** on a screen wider than 1440 px the menu under the avatar has “Limited width”, which keeps the page in a column in the middle (`--limit` and `--gutter` in `css/base.css`). It is remembered on the device, and `js/early.js` sets it before the first paint.
- **Picture** (`js/picture/`): a window from the top bar, to save or send a picture of the family. It has the same filter as everything else, and starts with the present view; the view, the person the captions are about (nobody at first, and only here: the charts on the page have no captions) and the proportions (`js/picture/formats.js`) are only about the picture. In chosen proportions the chart is laid out again with more room between the cards in the direction it lacks, up to 6 times (`js/tree/shape.js`). The slider changes the size of the cards against the tree and the room between them (`js/tree/look.js`), and their own proportions stay. The largest ones are `leastGap` apart, with the rows at `leastRoom`, both from `js/tree/views.js`; `tests/look.test.mjs` checks that nobody covers anyone. The background of the cards has a colour, an effect and a size (`js/picture/card-styles.js`); where it does not reach, the lines go on to the photos and the texts. The preview can be zoomed (`js/picture/zooming.js`), which does not change the picture. The quality (`QUALITIES` in `js/picture/formats.js`) is the size of the photos of people, from 32 to 256 pixels, which is their own size. The preview has at most the medium one; for a higher one “Save” draws the picture again. On a phone “Save” opens the menu of the device, because only that can put a picture among the photos; on a computer it saves the file. A picture too large for the device is smaller, and a message says how large the photos are.
- **Editing a card**: data, saving in chosen files, adding to a file, removing from a file (the bin), joining with another entry and conflicting data.

### How the site recognises the same person

What is written about the person decides, compared each time the files are opened. The first of the three that is met decides. In all other cases these are separate people.

**A. The same e-mail address** (the `email` column). The rest of the data may then differ, and the differences show as conflicts. The address matters more than the data. Two different addresses do not separate a person joined by the data, and show as a conflict; an address missing in one of the files does not.

**B. The same data:**

1. first name,
2. surname: the birth surname when both files have it. When it is missing in one of them, it is enough that the current surname stands for it, or that the current surnames are the same,
3. date of birth, at least the year, or the date of death when one of the two has no date of birth.

- The second first name may be missing: "Jan" matches "Jan Piotr", but "Jan Adam" and "Jan Piotr" are different names. Letter case and Polish diacritics do not matter, but the ending does: Kowalska and Kowalski are different surnames.
- The sex may be missing, but a man and a woman are two people.
- A date may be a year, a year with a month, or a full day. A less exact one matches every more exact one within it: `1943` and `1943-05-12`. The more exact one is shown, and the person gets a warning to make the files the same. Two different days or months are two people.
- So "Kowalska, born Nowak" is the same as "Kowalska" and as "Nowak", but not as "Kowalska, born Lis". The whole surname counts: Nowak-Kowalska and Kowalska are different. Someone who matches two people with different birth surnames is joined with neither.
- When a year alone matches two people with different days, it is joined with neither.
- A rough year (`ca. 1890`) only gives an idea, so it is the same as no date: it neither joins nor separates, even when both files have the same one.
- Any other text in a date (e.g. "before the war") is not erased: it is shown as it is, listed in the "Files" dialog as an entry to correct, and is the same as no date too.
- Nothing else counts, not even the place of birth: two different places are a conflict to correct, not two people.
- Different dates of death are two people, even with the same date of birth. A missing one does not matter.
- A year that is missing in one of the files, or in both, is not a contradiction: then C may join them.
- Entering, while editing, an address that a person from another file already has joins the two. The confirmation shows it. Within one file an address may belong to one person only, so typing it at another one offers to join them.
- The same three rules find a person entered twice in one file (`js/data/twins.js`). Such people get a triangle in the tree, and until they are joined nobody from another file is joined with them. While editing, the card offers "Join with this person", or changing the data so that they differ. For a relative in common both first names have to be known, because all children of the same parents have one. When someone fits two people who contradict each other, nobody is marked, and the card lists them to choose from.
- The same choice shows as soon as the data typed in the card, or in the card of someone being added, are those of someone else in the tree by any of the three rules, also in another file (`js/person/twins.js`). The card cannot be left with such data until one of the two is done. Someone added and joined at once is first written as a new entry, and the older one goes.
- **Two copies in one file:** "Join with another entry of this person" in edit mode merges two rows into one. The newer row, with the higher number, stays, the relationships of both move to it, empty fields are filled in, notes are combined, and for differing data you have to choose one value before the card can be left. The other row disappears from the sheet (undo: File > Version history). If that gave two biological mothers or two biological fathers, the parents have to be joined first. An ancestor cannot be joined with a descendant, nor the two people of a couple.
- **Joining despite an error in the data:** the same button. In the search dialog each entry has the file name and the number from the `id` column. After choosing, ordinary editing returns: differences show below the fields, like other conflicts, and the entries join in the tree after leaving the card, and in the sheets only after "Save". The data the site recognises a person by is preselected from the open card and can be changed. Afterwards the address, the data or a relative has to tell that it is one person; when a file that can only be viewed keeps other data, the site says so and links nothing.
- **Separating:** by correcting the data of one of the two in the sheet of that file. The card writes to every file with the person, so it does not separate. Each of the two then has the data and the family of their own file.
- **Nothing about joining is kept in the files.** Copying never stops for someone about whom too little is known: the question before saving says who will be in the tree twice. Adding a new person without relationships to several files needs a year or an address.

**C. One relative in common**, when the first name, the surname (as in B), the dates of birth and death and the sex are the same or missing in one of the files:

- The same data is compared as in B, by the same rules. The only difference is that here any of it may be missing.
- The relative is a parent, partner or child who is one person in both files, in the same role.
- Only an empty field counts as missing: "NN" or "nieznana" is a name like any other. Without the sex a mother and a father without names would be one person. Nothing else counts, not even places.
- A text that only says more is the same: Jan and Jan Adam, `1943` and `1943-05-12`.
- Any difference in these means two people, even with the same child: that child then has two biological mothers, which is an error to correct.
- It goes on from relative to relative, so a mother without data leads to her own mother.
- When two relatives on one side fit, such as two daughters called Ola, nobody is joined.

The end of the card says why the entries were joined.

### What happens to the family of joined people

- Children, parents and partners add up: shared ones appear once, the others are added.
- Only a relationship someone entered makes people partners. Parents of the same child without one stand together in the tree, but the card lists the other parent only next to the child, and the caption in a picture says “child’s mother” (`mates` in `js/family/family-index.js`).
- When a file has both people but not the relationship between them, both cards and the tree show a warning. While editing you keep the relationship, which writes it to the other files too, or remove it. A file that lacks one of the two people contradicts nothing.
- There can be one biological mother and one biological father. The site refuses to add a second one, and when the files already hold two, both the tree and the card of the child show an error. If the files have the same parents but with different data, the other pair is skipped until the data is made equal.
- The kind of relationship comes from the file that stands higher. A different kind in a later file shows on the card as a conflict.

### Rules

- Files stay separate. Removing a file from the list changes nothing in the sheets.
- The order of files matters and the browser remembers it. A new set keeps the order in which the files were chosen on Drive, and nothing depends on who is signed in. It does not change the sheets, so everyone can have their own order.
- A relationship with a person from another sheet adds to mine an ordinary row with their first name, surnames, sex, date and place of birth and e-mail address. That person also gets the relationships they have with others already in my file.
- The card shows which files a person comes from.
- A shared person: data comes from the file that stands higher, and empty fields are filled in from the next ones. The entries in all the files have to be the same, so every difference shows on the card as a conflict.
- Adding a relative starts with a short window (`js/person/add-relative.js`): what the relationship is (for a parent also whether it is the father or the mother), its type, the other parent, shared children (`js/person/relation-fields.js`), and then either someone chosen from the tree or "Add a new person". A new person opens in the panel with the same form as while editing (`js/person/new-card.js`). They are not in the tree yet: leaving the card adds them as one change (`js/person/new-draft.js`), "Remove person" at the end closes the card, and a card where nothing was entered adds nobody. Ticked at the start are only the siblings who share a biological parent with the person, never the children of a new partner (`likelyShared` in `js/person/relations.js`). A second parent is by default a biological one, of the opposite sex and married to the first. When the person a child is added to is not its biological parent, the window also asks who the other parent is to the child: at first the same for an adoptive or foster one, because people adopt together, and a biological one next to a step-parent. When someone in the tree fits by the same rules as in different files, the card offers to join with them, and cannot be left before that or a change of the data (`js/person/twins.js`). No second entry is made: the relation goes to the existing person, as when chosen from the tree, and what was typed fills in the empty fields of their card and is added to the note. Their card opens, and whatever differs shows next to the values from the files; what nobody chooses stays as it was in the tree (`js/person/typed-data.js`). A value that is only less exact, such as a year against a full day, is not a difference. When several different people fit, one has to be chosen from the list. An existing person can be chosen as any relative, also a close one, so a father can be a partner of his daughter. Left out are only the person themself, those already in the same relation (an existing partner as a partner) and anyone who would become their own ancestor (`cannotBe` in `js/person/relations.js`). A new wife gets the surname of her husband, and a new husband the one of his wife only when it differs from her birth surname (when that is empty, from the surnames of her biological parents, and when they are unknown too, nothing is filled in) and is not after an earlier partner; not in a partnership without marriage (`surnameAfterSpouse` in `js/person/name-hints.js`). The birth surname is filled in only when a woman's surname changes to another one: after a parent when one is known, or else the surname from before the change, unless someone typed their own (`birthNameFor`).
- A new person can also be added with no relationships (the first button on the editing bar). They stand beside the tree. With several files one has to choose where they will be.
- A new relative goes by default to the files of the person they are added to. With several files the card lists them, to choose others. The relation needs both people, so whoever is missing in a file is copied there with all their data, and the card says who. Someone already in the tree needs no choice: a file both people share is used, or else the one of the person they are added to.
- A relationship that would give someone a third biological parent or a loop is skipped. The card of the child shows it as an error, also while editing: e.g. two biological mothers, each with her file. The site does not suggest that the two are one person (`parentProblems` in `js/person/conflicts.js`).
- Only the chosen files open.
- Someone without access to one of the files sees the tree without that branch, and the file itself in the "Files" dialog with the reason. It opens again by itself once there is access, or after it is chosen with "Add from Drive".
- Everyone picks a file shared with them once, because the site gets access only to files chosen by the user.

### The same person in several files

- **Editing** is turned on once for the whole tree, with the button in the top right corner. Changes to many people gather in the browser and show in the tree right away, with a pencil on edited people, a plus on new ones and a bin on removed ones. Each change can be undone and redone until the save. "Save" lists the changes person by person (long lists start collapsed, and several changes of one field are one line), reads fresh files, repeats the changes on them and sends each changed file once (`js/data/edits.js`). If someone has changed the same thing in the meantime, the site asks, and a change that can no longer be repeated can be skipped. Copying people and ordering files in the "Files" dialog work outside edit mode.
- **Going back to a card:** the arrow beside the cross opens the card seen before this one, for example the parent after a child was added, and the changes of the present card are kept (`js/person/card-trail.js`). It is there only when there is a card to go back to, and closing the card begins the trail anew.
- **Accepting a card:** while the card has changes, a tick stands in place of the cross. It adds them to the list to save and leaves the card open, and the cross comes back. Clicking someone else, or pulling the card down on a phone, accepts them too.
- **Where changes go:** to every file with the person that may be edited. The card says which files these are, also when it is only viewed. The confirmation of a save says what will be replaced and what will not be visible despite the change.
- **A view-only file:** a person who is only in such files cannot be edited. They can be connected with someone from my file, or copied to it in the "Files" dialog.
- **A conflict** has an amber mark in the tree. It is corrected only in edit mode: the field is empty and a list with the value of every file hangs from it in an amber frame (`js/person/conflict-choice.js`). Nothing is chosen until you click a value or type one; then the list folds, and "Change the choice" opens it again. Saving writes the value to every file that may be edited. A note at the top of the card says that something differs, until everything is chosen (`js/person/differences.js`). A difference may also be left: the card can be closed, and the files stay as they are. Only two rows of one file cannot be joined before every difference is settled, because one row keeps one value. When a change of the data that tell who someone is would leave the old ones in a view-only file, the site asks first, because the tree will then show two people (`js/person/accept-card.js`). A view-only file keeps its value: below the field (`js/person/kept-values.js`) and before saving the site says in which file the change will not be saved, also when the files agreed until now. The difference stays marked until its owner corrects it. The same goes for the e-mail address and for the kind of a relationship. When files differ in whether someone is alive, "alive" and "deceased" are under the switch, and dates of death are under the date only when there are several to choose from (`deathQuestions` in `js/person/conflicts.js`). Only removing a relationship that a view-only file has is not possible, because the tree would still show it: its bin is faint and says why after a click.
- **Everything that differs is a conflict:** the entries of one person in different files have to be exactly the same. An empty field, another letter case and a birth surname in place of the married one give a mark too, as do a photo, a note and the kind of relationship (`equal` in `js/data/fields.js`).
- **Impossible dates:** when a parent was born in the same year as their child or later, both cards show a warning below the date of birth, also while editing. A step-parent may be younger, so they are left out. A year before 1500 or in the future gets a warning too, for both the birth and the death. The warnings do not block saving. A date of death earlier than the date of birth does: it cannot be saved (`readPersonForm` in `js/person/validate.js`). The same year, or a year against a day of it, is not earlier.
- **Copying and removing many people:** "Move people" in the "Files" dialog (`js/files/modify-dialog.js`). The filter chooses the people, as in the other windows, but nobody is chosen until someone picks a person, and the first one picked means only them. The choice does not change the tree. What will change is planned in `js/data/transfer-plan.js`, the same way for the window and for the save (`js/data/transfer.js`).
  - **Copying:** "From where" lists the files with the chosen people. Its order counts only for this copy: the first file that knows something decides, a more exact value goes before a less exact one, and the next files fill in the rest. "To where" lists only the files that would change. Data that differs there is overwritten, and the question before saving shows the old and the new values. An empty field erases nothing. Relationships are added or change their kind, but none disappears.
  - **Removing:** a relationship needs both people in one file. Whoever is also in another file, but has relatives here who are not chosen, connects the files, so they stay unless someone unticks them. If they have no year, the relative they are recognised by stays with them. Before saving the site names the people who will disappear and the relationships that will be lost.
  - **Moving** a branch is copying it with the scope "Branch", and then removing it from the old file. After copying the window opens again with the same people.
- **Statistics** count every known value and leave nothing out as unlikely. The site does not save a death before the birth, but one typed by hand in the sheet shows there too, so that it can be found and corrected.
- **Removing:** “Remove person” at the end of the card removes the person from every file that can be changed, and "Move people" from only some of them. With several files the card and the summary before saving name each file the person disappears from. It takes effect after saving. Until then the person stays in the tree, marked with a red bin, and can be opened and restored there or from the card of a relative, also after other changes. Search, the map and the statistics leave them out. As long as a person stays in some file, they are visible.
- **What is missing:** an empty field cannot hide a value from another file. Saving to several files is not a single operation: when it breaks off, the site says where it succeeded. "Try again" reads fresh files and repeats the changes only in the others.

## Signing in and starting

- Signing in with Google is required, for viewing too. When Google's access has expired, the site opens on the sign-in screen and then goes on to the last opened files. While working, it asks in a small dialog instead.
- After loading, everyone is on one chart, each person once: in the tree, in “Generations” with a row for each of them, or on the timeline (`js/tree/illustration.js`, `js/tree/lineage.js`, `js/tree/timeline.js`). The tree comes first, and later the view used last. Parents stand at the bottom and children above them, and the card lists relatives in the same order. In the tree and in “Generations” partners share a card, the man on the left. Partners who would then stand in two generations, such as someone who was with a father and later with his son, have separate cards joined by a dashed line. Brothers and sisters with the same parents stand from the oldest (`js/tree/lineage-order.js`): in the tree always, and in “Generations”, where crossing lines are harder to follow, unless fewer of them cross in another order. On the timeline those who bring in another family stand at the edges instead. A child's line starts between the parents, and partners with children stand next to each other as far as they can (`js/tree/lineage-cards.js`). Otherwise it starts above the mother, or above the father without her. Only the closest parents on a card have a line, so a biological father goes before a foster mother. Families with no ties stand side by side. The first one is the family with the most descendants, so everyone sees the same people in the same places. No card is open at first, and the chart is the same for everyone. Only on a phone, when the names on the whole chart would be too small to read, the first view is closer: at the signed-in person, or at the founder when it is not known who that is (`showStart` in `js/app/app.js`).
- **The tree** is the one from the background with the family on it: the same drawing (`js/tree/backdrop-draw.js`), and the finer branches and the clumps of leaves grow in the same way (`js/tree/crown.js`). Its trunk is at the generation with the fewest cards, however many people are on each, of those that nearly everyone comes from or leads to (`js/tree/illustration-places.js`), and out of equal ones at the oldest, so that more people are among the leaves: younger ones are in the crown, older ones on the roots. When that generation is one person or couple, they are on the trunk itself. Several couples stand above it, and then the roots of all of them meet in one trunk, so whose they are is clear only in “Generations”, or after pointing at a card, which lights up its roots. The limbs start side by side inside the trunk, the outer ones along its edges, so its outline goes on into theirs without corners (`js/tree/illustration-trunk.js`). The lower the generation, the thicker its branches, and none is thicker than the one it grows out of (`js/tree/illustration-thickness.js`, and their lines in `js/tree/illustration-limbs.js`). In the crown everyone stands a little higher or lower within their generation, but always above the parents. How much is worked out from the ID, so it looks like chance, but stays the same after any correction of the data. Every branch of the family has a clump of leaves of its own, so the crown is uneven and the highest where a family reaches the highest, and finer branches fill the places where nobody is (`js/tree/illustration-crown.js`). Each of these files begins with its rules.
- **Who cannot be edited:** while editing, a person in no file that may be edited has a grey crossed-out pencil on the photo. Their card opens, but cannot be changed.
- **From afar** the cards have no shadows (`.far` in `css/tree.css`): with hundreds of them Safari stutters while zooming.
- **What stands out**: an orange ring around the avatar of the person whose card is open, a paler glow around the avatar pointed at, a hint of orange and an orange edge on the cards of the marked people, and for a card pointed at, or with the focus of the keyboard, highlighted lines to the parents, partners and children, whose cards get an edge.
- **The filter** (the marked people, the scope and the generations, `js/person/scope.js`) is one for all the views, the map, the statistics, the picture and moving people. Changing it in one of them changes it everywhere, also after going back from a window. The tree is drawn again only once the window is closed (`showFilter` in `js/tree/tree-view.js`). Someone outside it who is searched for brings back everyone.
- One address can belong to one person only. Everyone with access to the sheet can see it.

- While the site waits for Google, it says so: a screen of its own when opening or creating a file, a small dialog when saving, and a spinner on the button elsewhere (`js/ui/progress.js`). Files already on screen are not read again when the list changes. Every save reads fresh ones.
- An empty tree has one button, "Add yourself". Someone who can only view it gets "Other files" instead.

## Sharing

"Share" at the top of the "Files" dialog gives access by e-mail address (`js/files/share-dialog.js`). A typed address, or one chosen from the suggestions, joins the list of people with access, and nothing is sent yet. A click on a person shows the files, each with its own switch: editing, viewing or no access. Every choice asks for a confirmation and then goes to Google at once; closing the window asks about those added without access to any file. Someone who is given access to a file gets the invitation from the bottom of the window. It has the name of the file and the plain address of the site, and follows the last choice until someone writes their own text, which can be done before it is sent (`js/files/letter.js`). Access by link is not offered, because a file opened that way cannot be chosen on Drive later; where it was turned on in Google, it can be turned off here. Requests for access are made and answered on Google's pages.

A simpler way is under the address on the card, also of someone being added (`js/files/share-on-save.js`): a tick and the permissions, for the files with that person which the user may share. It waits with the other changes, stands on the list to confirm, and goes out after the save. When sharing fails, the saved changes stay. A file that fails does not stop the invitations to the other files and people, and a message says what failed.

In files created on the site only the owner can share (`writersCanShare: false`). In older files this is changed in Google: Share > the gear icon.

## Recommended split

Split by who should see and edit, not by size. Best at a person who has died.

- **Shared ancestors**: shared widely.
- **My family**: a separate file with the living, shared with the closest relatives. It is opened together with the file of ancestors.

## To check in a trial

- Creating a sheet and its appearance in Google, a manual correction in a row.
- The first save of a sheet with missing columns.
- Creating a file, sharing it with a second account and saving from both.
- Picking a shared file, also on a phone.
- Selecting several files at once in the Google window, also inside a folder.
- Speed with several hundred people with photos.

## Out of scope for now

- Permanently merging two files into one.
