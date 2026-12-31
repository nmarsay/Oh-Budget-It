# Oh Budget It

A manual budgeting app for Pebble watches, designed on the Round 2. Record an amount and a category on the watch; the phone keeps the history.

## Using it

1. Set the pounds, or whatever your currency is, with Up/Down, then press Select.
2. Set the pence, then press Select.
3. Pick a category. The list opens at the bottom, so keep pressing Up to move through it. The spend is saved and sent to the phone.

To remove the last spend, press Select twice on 0.00 to open the graphs, then again to open the menu, and pick **Undo last**. It shows the spend, then Select removes it and Back cancels. You can go back one spend at a time. The watch remembers the last 7, and gets older ones from the phone if it is connected. To add an option to that menu, add it to `OPTIONS` in `src/c/menus.c`.

Hold Up or Down to change the amount quickly. It speeds up after 2 seconds, and goes faster for bigger amounts. The speeds are in `hold_speed` in `src/c/amount_screen.c`.

If the phone isn't connected, the watch holds up to 30 spends, or undos, and sends them the next time the app is opened with the phone connected.

To see your total, which counts only your share of split spends, and copy your spends as CSV, open the app's settings in the Pebble phone app and choose Export. The history is stored only on the phone, so removing the app may erase it.

To add a spend from any day in the last month without the watch, choose Spends in the settings and tap **Add a spend**. It needs a cost, a category and a date, and starts on today. It is saved, and counted on the graphs, when you press Save changes. Undo last on the watch can remove it too.

To correct a spend from the last month, choose Spends in the settings, open its day and tap it. Only today is open to start with, and each day shows its total. You can change its cost, split, category, date, where and what, or delete it. Nothing changes until you press Save changes, and until then you can put a deleted spend back. The graphs are updated when you save. The watch then forgets its own list for Undo last and gets the latest spend from the phone, so it needs the phone connected to undo spends from before that.

For spends that repeat, such as rent, use **Add recurring spend** below that list. Each needs a Where, a cost, a category, how often it repeats and its next date, and can be split. The phone adds it, dated the day it was due, the first time you open the app on the watch with the phone connected after that, and catches up on any it missed. One on the 31st uses the last day of shorter months. Changing or deleting a recurring spend leaves the ones it has already added. Undo last only covers spends from the watch, so delete an added one in the Spends tab.

To erase every spend, use **Delete all spending history** in the settings, under Export. It asks first, and it can't be undone. Categories, targets, the pay day, recurring spends and the names you have added or corrected stay.

## Full spend details

The settings, under Input, have two ways to add a spend. **Record categories only** asks for the amount, then the category. **Record full spend details** asks for the amount, where, what, the category if it isn't clear, then how to split it (if that is turned on).

- **The list** has up to 10 shops, with the ones you have used most in the last 3 months first. The bar starts on **Say a shop**, and **Skip** is at the end.
- **Names that are really the same** become the spelling you use most: Tesco, tesco. and Tesco's are one shop. Capitals, accents, spaces, punctuation, double letters, "the" at the start and an "s" at the end of a word don't count.
- **Names that are nearly the same** get a question, such as "Did you mean Sainsbury's?". Say yes and the phone remembers what it heard, so it won't ask about that again.
- **New shops** are checked with you before they are added.
- **What** is a list of up to 5 things from your last 30 spends at that shop. It opens on the most common, with **Say it** and **Skip** after them. A shop with none gets the usual question.
- **The category** comes from your last 5 spends at that shop, or from the ones for the same thing if you say what. If they all agree, it is filled in. If not, the list opens on the likeliest one.
- **Corrections:** the settings list every where and what, under Input. Change one, and your past spends change with it. The phone remembers what it was, so if the watch hears it that way again it still saves your version. Changing one to a name you already have joins the two.
- **Added names** can be put in the same lists before you use them. On the watch they come after the ones you use most, if there is room.
- **Undo last** makes the phone ask for the category the next time you use that shop, and forget the names it learnt for it. It keeps the corrections you made in the settings.

The phone does all of this in `src/pkjs/shops.js`, using the spends it already has and the names from the settings. To make it ask about more or fewer names, change `LIKE`.

The watch's own voice service turns speech into text, and the phone app sends the recording over the internet to do that. Answers can be up to 63 letters. Without the phone you can still pick from the list or skip, and the watch asks for the category.

## Currency

Choose one of 20 currencies in the settings, under Input. It starts as pounds. Changing it doesn't convert anything: £12.34 becomes $12.34. The CSV has no symbols, so it looks the same in any currency.

Indian rupees, Japanese yen and South Korean won have no pence in everyday use. For these the first number you set on the watch is the hundreds, then the last two digits, and the most is 999,999. Changing between one of these and the others moves the point: £12.34 becomes ¥1234.

The watch's big font doesn't have every symbol, so the watch shows EUR for €, JPY and CNY for ¥, KRW for ₩, Rs for ₹ and zl for zł.

To add a currency, add it to `LIST` in `src/pkjs/currency.js`. The parts of an amount can have up to 11 letters, or fewer with accents.

## Pay day

Set your pay day in the app's settings, under Display. Each budget period runs from one pay day to the day before the next. The choices are:

- Monthly on a date, which is the 1st to start with. In a month that is too short, it is the last day.
- Monthly on the last working day, Monday to Friday. It doesn't know about bank holidays.
- Weekly, every 2 weeks or every 4 weeks, counted from the date of any one of your pay days.

## Categories and targets

Open the app on the watch, then open its settings in the Pebble phone app. There is a row for each category, with its target and what you have spent in this pay period. Only your share of split spends counts. Targets are optional, and an amount over its target turns red. Press Save changes when you have finished; it stays grey until there is something to save. With version 2 or later of the Pebble phone app, the page stays open after saving.

- **Sort by** puts the list in order once, when you choose it: by name, by target, or by what you have used most. "Last month" is the month up to today, not the pay period. The order then stays until you sort or drag again.
- **Colours** belong to the places in the list, so the first category is always navy, and a category changes colour when it moves. The order keeps neighbouring colours easy to tell apart. The watch uses them for the highlight bar and the graphs. There are no reds or greens, because the graphs use those, and no black or white. To change them, edit `COLORS` in `src/c/settings.c` and `COLOURS` in `src/pkjs/settings.js`.
- **Order:** press and hold a category anywhere, then drag. The watch shows the list upside down: your first category is at the bottom, where the list opens, and Up moves to the next.
- **Renaming** a category renames it on the spends you have already saved.
- **Removing** a category keeps its spends, which are added up as "Other categories".
- **Reset categories** brings back the original list. Categories that are in both lists keep their targets.

You can have up to 20 categories, with up to 10 characters in each name, counting spaces. That fits every screen of a Round 2 at its Larger text size. A longer name from an older version ends in dots on the watch, and has to be shortened the next time you save the settings.

The original list is `DEFAULT_CATS`, in both `src/c/settings.c` and `src/pkjs/settings.js`.

## The graphs

Press Select twice on 0.00 to see how you are doing in this pay period. It starts with the total, and Up and Down go round your categories as if they were on a big wheel. Select opens the menu.

- The whole ring is the target.
- **The category's colour** is what you have spent, twice as thick as the rest of the ring, or a little less on small screens and when you are over the target, to leave room for the words. It is dark grey for the total.
- The **black line** is today's amount: an even share of the target for the days so far, counting today.
- The gap between them is **green** if you have spent less than today's amount, and **red** if you have spent more.
- When you go over the target, the red carries on past the top and covers the start of the category's colour. A quarter of the way round again means you are a quarter over. It stops at the black line, so the red goes all the way round when you are a long way over. Black and white watches don't show this.
- The short marks are the days of the pay period.

The total compares all your spending with all your targets added together, so it works best when every category has a target. A category without one has a blank ring and shows what you have spent. Only your share of split spends counts.

To leave out the categories with no target, turn that on in the app's settings, under Display. Their spends still count in the total.

**Line charts** can take the place of the rings, for the total and for each category. Choose them in the app's settings, under Display. The solid line is what you have spent, from one pay day to today, and the dashed line is an even share of the target for each day, so the aim is to stay below it. The top says how far you are from the dashed line today, to the nearest pound. The number beside the graph is the target. A category without a target has no dashed line. Without the phone, spends the watch is still holding all count as today's.

The total can also be a donut, with a slice in each category's colour and no marks. Choose it in the app's settings, under Display:

- **Donut of my budget:** the whole ring is the target, and light grey is what is left. When you go over the target, the slices fill the ring. It starts with all the slices and your total. Down goes clockwise round the slices one at a time, and Up goes back, to show each one's name, what you have spent, and how much of its target that is. That slice reaches further in than the others.
- **Donut of my spending:** the whole ring is what you have spent. Up and Down go round the slices in the same way, to show each one's name, what you have spent, and how much of the total that is.

With a donut, Up and Down don't go to the graphs for each category. Choose the progress ring or line chart to have those.

Spends in categories you have removed are a dark grey slice, called Other. Black and white watches don't have the donuts, because only the colours tell the slices apart.

The phone works out the amounts, in `src/pkjs/budget.js`, and the watch keeps the latest ones. Without the phone it adds new spends itself, and can move on to the next pay period once. On black and white watches, the ring is black up to what you have spent.

## Splitting spends

Turn on **Split spends with other people** in the app's settings, and the watch asks how to split each spend after you pick its category: Personal (just you), Joint (two people), or Three ways up to Ten ways. It then shows your share, to the nearest penny.

When it is off, new spends are Personal. Spends you have already split stay split.

## The CSV

The settings page shows every spend in the layout that BudgetingApp exports, oldest first, separated by semicolons:

    Where;What;Date;Category;Type;Cost;Expense
    Tesco;Weekly shop;04/10/2026;Food;Joint;42.50;21.25

`Cost` is the full price and `Expense` is your share. `Where` and `What` are `NA` for spends that have no answer. BudgetingApp itself only uses the types Personal and Joint. The layout is the same whatever is turned on in the settings.

**Copy CSV** copies it. **Save as a file** asks for a folder on the phone and saves it there, with the date and time in its name, so an older file is never replaced. The folder is remembered, and **Choose another folder** changes it. Android doesn't let apps have the whole Download folder, so use Documents or make a folder inside Download.

Saving needs version 2 or later of the Pebble phone app, because it uses a plugin: `plugin.js`, which writes the file. The `plugin` and `usesPermissions` parts of `package.json` set it up. The app only gets access to the folder you pick. It is in the app's list of permissions, where you can take it back.

## The ring

The ring fills as the amount goes up, then empties and changes colour at 1, 10, 100 and 1,000 pounds: blue, green, amber, red, black. The highlight bar in the menu with Undo last is the same colour. The most you can enter is 9,999.99. For currencies in whole numbers it changes at 100, 1,000, 10,000 and 100,000. To change the steps or colours, edit the `BANDS` list at the top of `src/c/amount_view.c`. On black and white watches the ring is black on white, whatever the amount.

## Other watches

The app builds for every Pebble except the original and the Pebble Steel (`aplite`), which have little memory and no microphone. Version 1.8.0 was the last to support them. Sizes in the code are for the Round 2 (`gabbro`), and `amount_view_scale()` converts them for other screens, so use it for any new layout. Amounts and messages that are too wide for a screen step down a size, but category names are all the same size.

The other watches have only been tested in the emulator. To stop supporting one, remove it from `targetPlatforms` in `package.json`.

## Text size

Everything except the amount follows the watch's setting in Settings > Display > Text Size. On the Round 2, the category list uses the same row sizes as the watch's app menu, and the same text size except on Larger, where it is one step bigger. The sizes are in the `TEXT_SMALL`, `TEXT_MEDIUM` and `TEXT_LARGE` lists in `src/c/text.c`.

## The icon

`design/icon.svg` is the drawing, made in Inkscape. After changing it, export the page as a 25 x 25 PNG with antialiasing off to `resources/images/icon.png`.

## How the code is organised

The watch's code is in `src/c`:

| File | What it does |
|---|---|
| `main.c` | Starts everything |
| `amount_screen.c` | The first screen: buttons for the pounds and pence |
| `amount_view.c` | Draws the amount and its ring |
| `graph_screen.c` | The graphs |
| `line_graph.c` | Draws a line chart |
| `days.c` | What had been spent by each day, for the line charts |
| `budget.c` | What has been spent in this pay period, for the graphs |
| `menus.c` | The category, split and options lists |
| `ask_screen.c` | Listening for spoken answers, and the question about what was bought |
| `where_screen.c` | The list of shops and the questions about them, when where is asked first |
| `undo_screen.c` | Undo last |
| `done_screen.c` | The last screen, which says what happened |
| `new_spend.c` | The spend being entered, and saving it |
| `spends.c` | Spends stored on the watch: the queue for the phone, and the history for undo |
| `currency.c` | The currency, and writing amounts in it |
| `settings.c` | The watch's copy of the settings |
| `storage_keys.h` | Where each thing is stored on the watch |
| `phone.c` | Messages to and from the phone |
| `list.c`, `text.c`, `ring.c`, `tween.c`, `screens.c` | Shared by the screens: lists, fitting text, drawing rings, movement, and closing screens |

The phone's code is in `src/pkjs`: `index.js` (messages), `spends.js` (the full history and the CSV), `shops.js` (which shop was meant, and its likely category), `recurring.js` (spends that repeat), `currency.js` (the currencies), `settings.js` (settings, pay periods and checks), `budget.js` (sums for the graphs), `preview.js` (the settings page's drawing of the watch's graph, which copies `graph_screen.c` and `line_graph.c`) and `settings_page.js` (the page itself). Work things out on the phone where you can, and send the watch just the result.

## Building

The Pebble SDK doesn't run directly on Windows, so use [CloudPebble](https://cloudpebble.repebble.com): import this repository from GitHub, then choose **Build & Run**.

## Versions

- `main` always holds a version that builds. Make each change on its own branch and merge it when it works.
- Version numbers are `major.minor.patch`: patch for fixes, minor for new features, major for big changes.
- For each release, update `version` in `package.json` and `CHANGELOG.md`, then tag the commit, for example `v1.1.0`.

## Credits

The code that draws the ring, and the way it is sized for different screens, are adapted from [Timer+](https://github.com/YclepticStudios/pebble-timer-plus) by Eric Phillips, and the animations are modelled on it. Timer+ is used under the MIT License; its copyright notice is in `licenses/timer-plus.txt`.

## Licence

Oh Budget It! is released under the MIT License; see `LICENSE`. The parts adapted from Timer+ remain under its own copyright notice.
