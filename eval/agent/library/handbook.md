# Branch library

The branch library connects neighborhood collections through a shared catalog and reader account. Each service has a short code that appears on receipts, in activity histories and in messages between branches. The same code travels with a record when the reader changes the display language. A translated label can take up more space on a screen, so the compact activity view pairs the code with a date and shows the full label when the entry opens.

Branch names refer to physical locations. A reader's home branch, the branch that owns a particular copy and the branch handling a visit can all be different. Dates on a branch calendar follow local time at that location. The calendar includes temporary closures as well as ordinary weekly hours. In the examples below, an open day is a date with at least one period of public service. A short Saturday opening counts as one open day.

The catalog groups copies under an edition. Several editions can share a title, and the spelling of a title sometimes differs across languages. Record identifiers stay the same across translations. The names and identifiers in the examples are fictional.

## packages/loans

The Loans service uses the code LN. A standard book loan lasts 21 calendar days. The due date moves to the next open day when the lending branch is closed on the original date. A standard loan has up to two renewals. A waiting hold on the same edition can prevent a renewal even when both renewals remain.

Each loan connects a reader account to one physical copy for the duration of a checkout. The entry includes the lending branch, the checkout time and the current due date. A small history records each successful renewal with the previous date alongside the new one. A copy can appear in many entries over its lifetime. The copy details panel groups those entries by checkout date, which helps distinguish consecutive visits by the same reader.

The reader's bookshelf places the earliest due items at the top. A row shows the title, a short format description and the due date. Expanding the row reveals the last few digits of the copy barcode and a count of completed renewals. On a narrow screen the format moves below the title. For a family borrowing several copies of a reading group selection, the barcode digits are often the easiest way to match books to rows.

At Alder Quay, loan LN-48162 covers copy B761409 of The Orchard Map. Its checkout on 5 May gives an initial due date of 26 May. In the sample calendar, the branch closes for repairs on 26 and 27 May and reopens on 28 May. The bookshelf shows 28 May from the start. The history has a single checkout entry, since the calendar adjustment happened during checkout and used neither of the available renewals.

The overnight reminder is a snapshot of the bookshelf at the time the message was prepared. A reader who renewed a book early in the morning may still receive a reminder showing the earlier date. The message footer gives the preparation time. Comparing that time with the latest renewal in the loan history usually explains the difference. A second possibility is a second copy of the same title, especially when the reminder covers several readers in a household.

## packages/holds

The Holds service uses the code HD. A ready hold stays on the pickup shelf for seven open days at the selected branch. Counting starts on the first open day after the ready notice. Travel between branches takes place before this period begins. The pickup deadline in the reader account includes the final day of collection.

A hold begins with an edition and a preferred pickup branch. The request keeps its own identifier as it moves through the queue. A copy identifier appears when a branch finds an available item and sets it aside for the request. A damaged item can go back for inspection while another copy takes its place. The original request date stays visible in the history through the change, along with the two separate copy assignments.

The account view separates requests that are waiting for a copy, items traveling to a branch and items ready for collection. The waiting view gives a position within the queue for the selected edition. Some titles have independent queues for large print, ordinary print and recorded editions. The format label under the cover image explains why two requests for the same story might show quite different positions even when placed only a few minutes apart.

Request HD-27518 follows a large print edition of Winter Ferry from Larch Hill to Stone Market. The dispatch scan on Thursday afternoon adds a journey to the history. At Stone Market, the receiving desk scans the crate on Friday morning and sorts the contents that afternoon. The reader sees the ready notice on Friday. Stone Market opens on Saturday and closes on Sunday, so Saturday is the first day of the collection period and Monday is the second.

A shelf slip carries a short collection reference that also appears in the ready notice. The reference can look unfamiliar to someone searching for the request identifier printed on an earlier receipt. Opening the collection panel brings the two values together with the branch name and shelf area. When a journey appears to have ended but the collection panel is still empty, the last scan often belongs to the delivery crate. The individual item scan appears later in the sorting history.

## packages/rooms

The Rooms service uses the code RM. A reader can reserve up to 120 minutes of study room time per local calendar day across the branch network. Bookings start and end on quarter hours. The daily total covers the time reserved by the organizer, so an invited guest's own booking total stays unchanged.

A room record describes a single space within a branch, including a floor, a seating capacity and a short set of features. Two branches can each have a room named Garden. Their location identifiers keep the schedules separate. The booking record links one space to an organizer and a start and end time. The display name of the room comes from the location directory, so a recently renamed space may appear under its old name on a printed confirmation.

The day view lays out one column per room. Shaded intervals show times when a space is unavailable, including periods set aside for maintenance. Selecting an open interval reveals its duration and the room features beside the schedule. In the compact view, a strip of floor names replaces the wide row of columns. The selected date remains in place when a reader changes floors, making it possible to compare afternoon availability across a large building.

Booking RM-63027 at Willow Steps covers the quiet room on the upper floor from 10 a.m. to 11.15 a.m. Its organizer has used 75 minutes of the day's allowance. A second reservation from noon to 12.45 p.m. at nearby Canal End brings the total to 120 minutes. The travel time between the two buildings appears as an empty interval in the organizer's day view. Each confirmation includes directions from the entrance of the corresponding branch.

An empty stretch in the schedule sometimes looks long enough for a meeting until the reader opens the interval details. A room that closes at a quarter past four has three available quarter hours after half past three. On a phone, the final shaded block can sit just outside the visible area. The end time above the duration selector gives the exact boundary. The same panel shows how many minutes the organizer has already reserved elsewhere that day.

## packages/returns

The Returns service uses the code RT. A book left in an overnight drop before the branch opens receives credit for the previous open day. The return history shows both the credited date and the time of the collection scan. A book returned to a different branch can begin its journey home as soon as the receiving branch records the return.

A return record identifies the copy, the receiving location and the channel used for collection. The channels include a staffed counter, a self service station and an outdoor drop. A collection run groups items taken from the same drop during a single visit by the morning team. The run has a time of its own. Individual scans can stretch across much of the morning when a long weekend has filled several carts with books, magazines and recordings.

The receipt view groups items by credited date. Each group opens to show the titles and the ending digits of their barcodes. For a boxed set, the catalog description gives the expected contents, such as four discs and a booklet. A small inspection mark beside the description means the branch is checking those contents. Opening the mark reveals the latest note from the desk and the time of the inspection, which can be several hours after the collection scan.

In return RT-90431, a copy of Birds of the Estuary reaches the outside drop at Copper Lane on Sunday afternoon. The branch closed at five on Saturday and opens again on Monday morning. The Monday collection includes the book, so the receipt gives Saturday as the credited date. Its scan history begins on Monday. A routing entry later that afternoon places the book on a cart for Mill Bridge, the branch that holds the local history collection.

The catalog can continue to show a book as unavailable after it has disappeared from the reader's bookshelf. Opening the copy history reveals whether the item is traveling, waiting for inspection or resting on a sorting cart. At branches with several floors, the shelving team records a cart's arrival in the collection area before putting away individual books. The time beside that arrival can help the desk estimate when a recently returned title will be back in its usual place.

## packages/events

The Events service uses the code EV. A registration can cover up to four seats for a single session, including a seat for the person making the booking if they plan to attend. A party on the waiting list receives an offer when enough places open together for everyone in the group. Each session has its own attendance count.

An event description holds the title, a summary, the intended audience and the languages spoken by the presenter. A session adds a specific date, location and capacity. A touring storyteller can have one event description and several sessions at different branches over a school holiday. Each registration refers to one of those sessions. The attendance record includes the size of the party at booking and a separate count of guests who arrived, which helps explain differences between advance figures and the final audience.

The public calendar displays a single card for a series of related sessions. Expanding the dates reveals a row for each appearance with a branch name, a starting time and an availability message. A language filter on the calendar uses the presentation languages. The language selector in the page header changes the surrounding labels and any translated descriptions. A reader browsing the calendar in English can therefore find an afternoon workshop conducted entirely in Bengali and read its English summary.

Registration EV-53286 belongs to a party of three at the Salt Meadow printmaking workshop. The studio has sixteen seats and fourteen are already taken when the group joins the waiting list. The calendar still shows two seats available for that afternoon. A cancellation releases one more place, and an offer for three seats appears in the group's account. The confirmation that follows acceptance shows the workshop entrance on Foundry Street and the name of the studio on the second floor.

The printed guest sheet carries a preparation time in the bottom margin. Changes made after printing appear in the live attendance view, where a search by registration identifier brings up the whole party. A guest arriving separately may find that a companion has already checked in. The attendance panel shows the number of people still expected under that registration. A count of zero can also follow a change in party size, which appears in the booking history alongside the earlier seat count.

## packages/cards

The Cards service uses the code CD. A standard library membership lasts three years from enrollment or renewal. A replacement card keeps the membership's existing expiry date. The reader account connects successive cards, so open loans, collection notices and upcoming reservations remain together when a worn card is exchanged at a branch or a lost card is replaced.

The membership record holds a home branch, a preferred language for correspondence and the dates of the current membership period. A separate card record tracks each physical issue, including its printed number, the issuing branch and the date it entered circulation. The account history displays a short ending from each number. Readers who have collected several cards over the years can distinguish a replacement issued during a visit to another neighborhood from the original card issued near home.

The membership screen places a digital barcode above the reader's display name. Expanding the details beneath it reveals the home branch and expiry date, followed by the delivery preferences for notices. A preview near the language selector shows a sample greeting and a date in the selected language. Some readers share a device with family members who prefer different languages. The name above the preferences identifies whose correspondence the preview represents, even when the device menus use another language.

Membership CD-81725 began at Pine Arcade on 14 September 2024. The original card ending in 3851 cracked along the edge and a librarian at North Landing issued a replacement ending in 6294 in April 2026. The membership screen still shows 14 September 2027 as the expiry date. Both issues appear in the card history, with the newer one first. A receipt from the previous winter carries the earlier ending, which helps connect that visit with the correct membership.

A saved picture of a digital card can outlive the physical card it represents. When a checkout station has trouble reading a familiar barcode, the ending shown on the current membership screen offers a quick comparison with the saved picture. If the numbers match, the station's preview may reveal a cropped edge or a band of reflected light. The full screen barcode view leaves a clear margin around the bars and temporarily hides the surrounding membership details until the reader closes it.
