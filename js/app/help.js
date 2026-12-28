import { MAX_CARDS } from '../tree/plan.js';
import { html } from '../ui/dom.js';

export const helpText = () =>
  html`<dl class="help">
    <dt>Person card</dt>
    <dd>
      Click an avatar. The card shows the person’s data and closest relatives. On a phone, close it with the X
      or by pulling it down.
    </dd>
    <dt>Editing</dt>
    <dd>
      The “Edit” button in the top right corner of the tree turns on editing for every card. Change as many
      people as you like, then choose “Save”. A green pencil marks changed people and a green plus marks new
      ones. The arrows undo and redo one step at a time and show the person it was about. Nothing goes to the
      files until you save. Double-click a parent, partner or child on the card to move on to them.
    </dd>
    <dt>Quicker filling in</dt>
    <dd>
      Names already in the family are suggested while you type. A new child gets the surname and the birth
      surname after the father, or after the mother when there is no father. The calendar next to a date lets
      you choose the year alone, the year and the month, or the exact day. Below an address on the card you
      can share the tree with that person right away.
    </dd>
    <dt>Your avatar at the top</dt>
    <dd>
      Moves the tree to you, if the Google account you sign in with is entered on your card. When you are in
      the tree in several places, each click moves on to the next one.
    </dd>
    <dt>Someone unknown</dt>
    <dd>
      You can add a person without the first name or the surname. One thing is enough, for example the sex or
      a note. The tree shows what is known, or “Unknown”. “What is missing” in the statistics lists such
      people.
    </dd>
    <dt>Person’s photo</dt>
    <dd>
      While editing, click the photo circle and choose a file. Then move and zoom the photo to crop the face.
      Only the crop is saved, so keep the original.
    </dd>
    <dt>Labels under people</dt>
    <dd>
      They say who someone is to the selected person, e.g. wife, father-in-law or nephew. Click someone else
      and they all change. When no one is selected, there are no labels.
    </dd>
    <dt>The whole tree and one person’s tree</dt>
    <dd>
      In the tree view parents are at the bottom and their children above them. Families with no link yet
      stand side by side. Double-click an avatar in the tree to show only that person and their descendants; a
      click on the greyed-out parents goes one generation back. The logo at the top brings back the whole tree
      and refreshes the files. Double-click the background to zoom in there, and the button with a frame at
      the bottom shows everyone at once.
    </dd>
    <dt>Going back</dt>
    <dd>
      The back button of the browser returns to where you were: the same part of the tree, the open card, or
      the window with its choice and list. It skips editing.
    </dd>
    <dt>Map</dt>
    <dd>
      “Map” at the top shows everyone, or only the chosen people and their relatives, each at the last known
      place, or at the place you choose: burial (only the deceased), residence or birth. The colour of the pin
      tells which one it is. Places are found by name, and only the names of places are sent to the map
      search. While you type a place, suggestions appear: chosen lately, already in the family and from the
      map. You can mark the exact spot of a grave while editing, with the button below the place of burial.
    </dd>
    <dt>Statistics</dt>
    <dd>
      “Statistics” at the top shows charts: length of life, age differences in couples and between siblings,
      number of children and grandchildren, names and places. Choose one or more people to count only their
      relatives, ancestors or descendants, and compare women and men, generations or families. Click a bar, or
      “Least” and “Most”, to see who is behind it, and double click a person to find them in the tree.
      Everything is counted in your browser.
    </dd>
    <dt>Minus and plus</dt>
    <dd>
      They collapse and expand a couple’s children. At the bottom, “Collapse” hides the whole youngest
      generation and “Expand” gives everyone one more. At most ${MAX_CARDS} cards are shown at once. A family
      member has a solid circle and their partners a dashed one. When a marriage joins two families, the
      children appear in one of them and the couple has a plus in the other.
    </dd>
    <dt>Timeline</dt>
    <dd>
      The family is shown on a timeline at first: everyone once, at the height of the year of birth. “View” at
      the bottom changes it into a tree. “Collapse” hides the generation furthest from the selected people,
      both among their ancestors and descendants, and “Expand” brings back one generation on both sides.
      “Scope” leaves only some relatives of the selected people: their line, descendants, ancestors or the
      whole kin.
    </dd>
    <dt>Several people at once</dt>
    <dd>
      On the timeline, click a card anywhere to open it, and double-click it to select the person for the
      scope. Selected cards have a green edge. Doing it again deselects the person, and the number with a
      cross on the bottom bar deselects everyone. With someone selected, “Scope” appears at the bottom and
      shows only the relatives of all of them.
    </dd>
    <dt>Picture to save or print</dt>
    <dd>
      The last button at the bottom makes a picture of everyone who is in the chart now, also beyond the edges
      of the screen. You can save it, print it or send it. It is made on your device.
    </dd>
    <dt>Files</dt>
    <dd>
      A tree can be made of several sheets on Drive. In “Files” you add, create and share them, remove them
      from the list and set their order. The eye hides a file: it stays on the list, but it is not in the
      tree. “Modify” moves or copies people between files and removes them, also together with their
      descendants. When data differs, the file higher on the list wins. While editing a card you tick the
      files to save to, and the bin removes the person from a file. “Share” gives people access to the ticked
      files: type an address or the name of a file, which adds everyone with access to it, press Enter, and at
      the end send the invitations to everyone at once. Click a person with access to change what they can do
      with each file.
    </dd>
    <dt>The same person in two files</dt>
    <dd>
      The site joins entries that have the same e-mail address, or the same first name, birth surname (the
      usual one if it is missing), year or date of birth, and place of birth. A year matches a full date, one
      first name matches two (Jan and Jan Adam) and an empty place matches any, unless two different people
      would fit.
    </dd>
    <dt>Joining and separating by hand</dt>
    <dd>
      To join two entries of one person, choose “Link to another entry of this person” while editing, find the
      other one, choose the correct data and save. Two entries in one file are joined the same way: one stays,
      with the relatives of both. To separate two people, tick only one file while editing and correct in it
      the data the site joined them by.
    </dd>
    <dt>Triangle with an exclamation mark</dt>
    <dd>
      In the tree it marks people whose data differs between files, even if only in a note, a photo or how
      exact a date is. While editing, choose the correct value under the field and save. In “Files” it marks a
      sheet with entries to fix and opens their list.
    </dd>
    <dt>Sheet</dt>
    <dd>
      All the data is in Google Sheets, but change it only on this site. In the relationships tab, “5, parent,
      1” means that the person with the id 5 is a parent of the person with the id 1. In the sheet you can
      also restore an earlier version (File > Version history), make a copy or download an Excel file.
    </dd>
  </dl>`;
