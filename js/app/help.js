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
        To move on to one of them, click them on the card, and the arrow beside the cross returns. On a phone,
        close the card with the cross or by pulling it down.
      </dd>
      <dd>Click the same person again to close the card. Selecting is undone the same way as it is done.</dd>
      <dt>Finding someone</dt>
      <dd>
        In the search at the top, type a first name, a surname (also a birth surname), a year, a place or the
        name of a relative. A crossed-out eye means that the tree does not show this person now. Choose them,
        and it shows everyone again.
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
        Changes in a card are kept when you close it or click someone else. People you may not edit have a
        grey crossed-out pencil, and their card cannot be changed. The arrows next to “Save” undo and redo
        changes one by one.
      </dd>
      <dd>
        Until you save, a green pencil in the tree marks changed people, a green plus new ones and a red bin
        those to be removed.
      </dd>
      <dt>Adding people</dt>
      <dd>
        While editing, open the card of someone from the family and choose to add a parent, a partner or a
        child. In the window say what the relation is, and choose someone from the tree or “Add a new person”.
        Their card opens, the same as while editing. They join the tree once you close the card or move on.
      </dd>
      <dd>
        If you do not know yet how someone is related, use the button with a person and a plus next to “Save”.
      </dd>
      <dt>When you do not know everything</dt>
      <dd>
        One thing about a person is enough, for example the sex or a note. Leave empty what you do not know,
        without “NN” or “unknown”. In a date you can give the year alone, the year and the month, or a rough
        year, e.g. ca. 1890. “What is missing” in the statistics shows what is left to fill in.
      </dd>
      <dt>Suggestions</dt>
      <dd>
        While you type a name or a place, the site suggests those already in the family. A new child gets the
        surname of the father, and a wife the one of her husband. A husband gets the surname of his wife only
        when it differs from her birth surname, or from the surnames of her parents when the birth surname is
        empty. When a woman’s surname changes, the one of her father goes to the birth surname. Without a
        father nothing is filled in. You can change it all.
      </dd>
      <dt>Photos</dt>
      <dd>
        While editing, click the photo circle on the card, choose a file and set the face inside the circle.
        The photo of a grave is chosen below the date of death. Only the part you set is saved, so keep the
        original. The bin next to a photo removes it.
      </dd>
      <dt>Removing people</dt>
      <dd>
        “Remove person” is at the end of the card while editing. Until you save, you can change your mind:
        click the person in the tree and choose “Restore the person”.
      </dd>
    </dl>
    <h3>Views of the family</h3>
    <dl>
      <dt>Tree, generations and timeline</dt>
      <dd>
        The first button at the bottom shows the present view and lets you choose another one. In the tree the
        generation with the fewest cards is at the trunk, its descendants are above it among the leaves, and
        its ancestors below it on the roots.
      </dd>
      <dd>
        “Generations” shows the same people in straight rows: parents at the bottom, children above them, and
        couples side by side on one card. The timeline shows everyone at the height of their year of birth.
      </dd>
      <dd>
        The line to a child starts between the parents. When they do not stand next to each other, it starts
        above the mother, or above the father when the mother is not given. Biological parents go before
        foster ones.
      </dd>
      <dt>Only part of the family</dt>
      <dd>
        Hold a card for a moment, with the mouse or a finger, to select the people on it. A click with Ctrl
        held down (Cmd on a Mac) does the same, and on a phone also a tap with a second finger while the first
        one rests on the screen. You can select more cards one after another. Selected cards take the colour
        of the branches. In the tree a couple is selected together. A button with the scope then appears at
        the bottom: everyone, or only their closest ones, family, relatives, line, branch, ancestors or
        descendants. The number with a cross deselects everyone, and a click on the logo shows the whole
        family again. The choice stays when you change the view or open the map, the statistics or the
        picture.
      </dd>
      <dt>Who is who to whom</dt>
      <dd>
        In “Picture”, choose someone in “Relationships to a person”, and the captions under the others say who
        they are to them, e.g. wife, father-in-law or nephew.
      </dd>
      <dd>Point at a card with the mouse to see its lines to the parents, partners and children.</dd>
      <dt>The chart and the screen</dt>
      <dd>
        The chart fills the free place on the screen by itself, and changes its shape with the window. On a
        very wide screen “Limited width” in the menu under your photo keeps everything closer together, in the
        middle.
      </dd>
      <dt>Only some generations</dt>
      <dd>
        The button with two sliders at the bottom, “Range of generations”, has a slider with two handles: the
        oldest and the youngest generation to show. The others disappear together with their relations, so
        without the grandparents the relatives of a marked person do not include cousins. Generations of the
        marked people cannot be hidden. The oldest generation of the whole family is number 1, and the numbers
        stay the same when some are hidden. The same slider is on the map, in the statistics, in the picture
        and when moving people, and works everywhere at once.
      </dd>
    </dl>
    <h3>Map, statistics and pictures</h3>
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
      <dd>Click a bar to see who is behind it, and click a person to find them in the tree.</dd>
      <dt>Picture to save or send</dt>
      <dd>
        “Picture” at the top makes a picture of the family. You choose the people, the view, and the person
        whose relatives the captions name. On a phone “Save” opens a menu, from which it can go to your photos
        or to someone.
      </dd>
      <dd>
        Choose the proportions, for example 7:5 for an A4 sheet, and turn the picture to landscape or
        portrait. The cards move apart to fill it, so also a very wide family looks good in print.
      </dd>
      <dd>
        The background of the cards can be white, green like the branches, or none. It can be solid, frosted
        or see-through, and it can take the whole card or only the place around the texts.
      </dd>
      <dd>
        With the slider you make the cards smaller or larger against the tree and the room between them. Zoom
        in on the preview, with the wheel, two fingers or the buttons, to check the details. That does not
        change the picture.
      </dd>
      <dd>
        The quality says how large the photos of people are, from 32 to 256 pixels. Medium is enough for most
        uses. The highest one is for large prints, but the file is larger and takes a while.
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
        The bin takes a file off the list, and the file stays on Drive. Later changes do not go to it until
        you add it again.
      </dd>
      <dd>
        What you correct on a card goes to all the files with that person. To copy someone to another file, or
        to remove them from one, choose “Move people”, the arrows at the top of “Files”. When you add someone,
        “Saved in” says where they will be, and you can change it.
      </dd>
      <dt>Sharing the tree</dt>
      <dd>
        Choose “Share”, the person with a plus at the top of “Files”, type an address and press Enter. The
        person appears in the list with every file: choose what they can do in each, and the file is shared at
        once. Google sends the message from the bottom of the window. Click a person on the list to change
        their access or remove it.
      </dd>
      <dd>
        You can also tick “Share the files” under the address when you edit or add someone. They get the files
        they are in once you save.
      </dd>
      <dd>
        A person on the list also shows the files they can open although they have no card there. Below are
        the people with an address on their card who have no access yet.
      </dd>
      <dt>Many people at once</dt>
      <dd>
        With several files, “Move people” in “Files” works on many people at once. You choose them as in the
        other windows: a person alone, or with their relatives. When you copy, the first file on the list
        “From where” decides about data that differs.
      </dd>
      <dd>
        To move a branch of the family, choose a person and the scope “Branch”, copy it to the new file, and
        then remove it from the old one. Leave there the people who connect the files, so that no relation is
        lost.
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
        In the tree it means that something about a person is to correct: the files say different things, for
        example give another date, or only some of them have a relation, or a date cannot be right, for
        example a death before the birth. Open the card while editing, choose the correct value from the list
        under the field or correct the date, and save. A difference may also stay as it is. The statistics
        list everyone with such data under “To check”.
      </dd>
      <dd>In “Files” it opens the list of entries to fix in the sheet.</dd>
      <dt>The same person in two files</dt>
      <dd>
        The tree shows such a person once. The site recognises them by the e-mail address, or by the first
        name, birth surname and at least the year of birth or death. The second name may be missing, but
        Kowalska and Kowalski are different surnames. When one of the files has no birth surname, the same
        current surname is enough. The sex and the date of death may be missing, but when they differ, these
        are two people. A rough year, e.g. ca. 1890, is the same as no date. Nothing else counts, not even the
        place of birth.
      </dd>
      <dd>
        One relative in common is enough too, a parent, partner or child, when the first name, surname, dates
        of birth and death and sex are the same or missing in one of the files. In all other cases these are
        separate people.
      </dd>
      <dt>Someone is in the tree twice</dt>
      <dd>
        By the same rules the site finds people entered twice in one file, and marks them with a triangle.
        While editing, choose “Join with this person” on the card, settle what differs and save. The relatives
        of both stay, and the older entry disappears from the sheet. The same choice shows on the card when
        you change the data into those of someone already in the tree. When you add someone who is already
        there, you can join with them too: what you typed fills in their data, and the differences show on
        their card. If this is someone else, change the data.
      </dd>
      <dd>
        When the site does not find them, choose “Join with another entry of this person” and find the other
        entry.
      </dd>
      <dt>Two people were joined into one</dt>
      <dd>
        Correct the data of one of them in the sheet of that file, for example the year of birth, and refresh.
        People whose data does not agree are never joined, unless they have the same e-mail address.
      </dd>
    </dl>
  </div>`;
