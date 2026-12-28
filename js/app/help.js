import { html } from '../ui/dom.js';

/** By what people want to do, from the first steps to the rare cases. */
export const helpText = () =>
  html`<div class="help">
    <h3>First steps</h3>
    <dl>
      <dt>Moving around</dt>
      <dd>Drag the tree to move it. Zoom with the mouse wheel or with two fingers.</dd>
      <dd>
        The button with a frame at the bottom shows everyone at once. The logo at the top does the same and
        also loads what others have changed.
      </dd>
      <dt>Person card</dt>
      <dd>
        Click the circle with a photo or initials. The card shows what we know about the person, and their
        parents, partners and children.
      </dd>
      <dd>
        To move on to one of them, double-click them on the card. On a phone, close the card with the cross or
        by pulling it down.
      </dd>
      <dt>Finding someone</dt>
      <dd>
        In the search at the top, type a first name, a surname (also a birth surname), a year, a place or the
        name of a relative.
      </dd>
      <dt>You in the tree</dt>
      <dd>
        Open the menu in the top right corner and click the first row: the tree moves to you. The first time,
        the site may ask who you are and link your Google account with your card.
      </dd>
      <dt>Going back</dt>
      <dd>
        The back button of the browser takes you to the previous card, view or window. It also works between
        cards while editing, but after you save or cancel, it does not return to editing.
      </dd>
    </dl>
    <h3>Editing</h3>
    <dl>
      <dt>Changing data</dt>
      <dd>
        Choose “Edit” in the top right corner of the tree (on a phone it is just a pencil). Correct as many
        people as you like and choose “Save” at the end. Until then nothing goes to the files.
      </dd>
      <dd>
        The tick at the top of a card accepts its changes, and so does clicking someone else. The arrows next
        to “Save” undo and redo changes one by one.
      </dd>
      <dd>
        Until you save, a green pencil in the tree marks changed people, a green plus new ones and a red bin
        those to be removed.
      </dd>
      <dt>Adding people</dt>
      <dd>
        While editing, open the card of someone from the family and choose to add a parent, a partner or a
        child. It can be a new person or someone who is already in the tree.
      </dd>
      <dd>
        If you do not know yet how someone is related, use the button with a person and a plus next to “Save”.
      </dd>
      <dt>When you do not know everything</dt>
      <dd>
        One thing about a person is enough, for example the sex or a note. In a date you can give the year
        alone, or the year and the month. “What is missing” in the statistics shows what is left to fill in.
      </dd>
      <dt>Suggestions</dt>
      <dd>
        While you type a name or a place, the site suggests those already in the family. A new child gets the
        surname after the father, or after the mother when there is no father, and you can change it.
      </dd>
      <dt>Person’s photo</dt>
      <dd>
        While editing, click the photo circle on the card, choose a file and set the face inside the circle.
        Only that part is saved, so keep the original.
      </dd>
      <dt>Removing people</dt>
      <dd>
        “Remove person” is at the end of the card while editing. Until you save, you can change your mind:
        click the person in the tree and choose “Restore the person”.
      </dd>
    </dl>
    <h3>Views of the family</h3>
    <dl>
      <dt>Timeline and tree</dt>
      <dd>
        “View” is the first button at the bottom. The timeline shows everyone at the height of their year of
        birth. The tree shows couples and their children: parents at the bottom, children above them.
      </dd>
      <dd>
        In the tree a member of the family has a solid circle, and a partner from another family a dashed one.
      </dd>
      <dt>Only part of the family</dt>
      <dd>
        On the timeline, double-click one or more people to select them. “Scope” then appears at the bottom:
        choose their relatives, line, ancestors or descendants. The number with a cross deselects everyone.
      </dd>
      <dd>
        In the tree, double-click a person to see only them and their descendants. Click the greyed-out
        parents below to go back one generation, or the logo to see everyone.
      </dd>
      <dt>Who is who to whom</dt>
      <dd>
        In the tree, click a person and the captions under the others say who they are to them, e.g. wife,
        father-in-law or nephew.
      </dd>
      <dt>Collapsing and expanding</dt>
      <dd>
        In the tree, the minus by a couple hides their children and the plus shows them. When a marriage joins
        two families, the children are drawn in one of them, and in the other the couple has a plus.
      </dd>
      <dd>“Collapse” and “Expand” at the bottom hide and show a generation at a time.</dd>
    </dl>
    <h3>Map, statistics and picture</h3>
    <dl>
      <dt>Map</dt>
      <dd>
        It shows where people are buried, live or were born. You choose the place and the people, and the
        colour of the pin tells which place it is. Only the names of places are sent to the map search, never
        the names of people.
      </dd>
      <dd>
        You can mark the exact spot of a grave: while editing, use the button below the place of burial.
      </dd>
      <dt>Statistics</dt>
      <dd>
        Charts of the length of life, age differences, children, names, places and more, for the whole family
        or only for chosen people. You can also compare women and men, generations or families.
      </dd>
      <dd>Click a bar to see who is behind it, and double-click a person to find them in the tree.</dd>
      <dt>Picture to save or print</dt>
      <dd>
        The last button at the bottom makes a picture of the present view, also of the part beyond the edges
        of the screen. You can save it, print it or send it.
      </dd>
    </dl>
    <h3>Files and sharing</h3>
    <dl>
      <dt>Files</dt>
      <dd>
        A tree can be made of several files on Google Drive, for example one for each family. In “Files” you
        add them, create new ones and set their order. When they give different data, the tree shows the data
        from the higher one.
      </dd>
      <dd>
        The eye hides a file for a while. The bin only takes it off the list, and the file stays on Drive.
      </dd>
      <dd>With several files, you choose on the card while editing which ones the changes go to.</dd>
      <dt>Sharing the tree</dt>
      <dd>
        In “Files” choose “Share”, tick the files, type an address and press Enter. You can add more people,
        and then send all the invitations with the “Share” button. Instead of an address you can type the name
        of a file, to add everyone who has access to it.
      </dd>
      <dd>In the same window, click a person to change or remove their access.</dd>
      <dt>Many people at once</dt>
      <dd>
        With several files, “Move people” in “Files” moves, copies or removes many people at once, also
        together with their family.
      </dd>
      <dt>Google Sheet</dt>
      <dd>
        All the data is in an ordinary Google Sheet, but change it only on this site. In the sheet you can
        restore an earlier version (File > Version history), make a copy or download an Excel file.
      </dd>
    </dl>
    <h3>When something does not match</h3>
    <dl>
      <dt>Triangle with an exclamation mark</dt>
      <dd>
        In the tree it means that the files say different things about a person, for example give another
        date, or that only some of them have a relation. Open the card while editing, choose the correct value
        and save.
      </dd>
      <dd>In “Files” it opens the list of entries to fix in the sheet.</dd>
      <dt>The same person in two files</dt>
      <dd>
        The tree shows such a person once. The site recognises them by the e-mail address, or by the first
        name, birth surname, date and place of birth. The year alone is enough, and the second name or the
        place may be missing.
      </dd>
      <dt>Someone is in the tree twice</dt>
      <dd>
        While editing, choose “Link to another entry of this person” on the card and find the other entry.
        Where they differ, choose the correct data and save. The relatives of both stay.
      </dd>
      <dt>Two people were joined into one</dt>
      <dd>
        While editing, leave only one file ticked on the card, correct there the data that made them look the
        same, for example the year of birth, and save.
      </dd>
    </dl>
  </div>`;
