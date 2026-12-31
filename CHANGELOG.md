# Changelog

## Unreleased

- Add a spend from any day in the last month, at the top of the Spends tab in the settings.

## 3.0.0

- A new Spends tab in the settings lists your spends from the last month, under days that open and close. Tap one to change its cost, split, category, date, where or what, or to delete it.
- Recurring spends, in the same tab, are added for you when they are due: weekly, every 2 or 4 weeks, monthly, every 3 months or yearly.
- Save the CSV as a file, in a folder you choose on the phone. It is in the settings under Export, and needs version 2 of the Pebble phone app.
- Choose from 20 currencies in the settings, under Input. Amounts aren't converted. Yen, won and rupees are in whole numbers, up to 999,999.
- Choose between Record categories only and Record full spend details in the settings, under Input. Full details asks where and what before the category. The watch starts with a list of your most used shops, or you can say one. If it sounds like a shop you have used before, it asks if you meant that and remembers the answer, and it checks before adding a new shop. The category is the one you used there before, so it only asks when it isn't sure. For what, the watch lists what you usually buy at that shop, with the most common first. This replaces the settings that asked where and what after the category.
- The watch no longer asks for a spoken answer if the phone disconnects while the app is open.
- The graphs are big buttons in the settings, under Display, with a short description of each.
- A new graph, the line chart, shows what you have spent day by day through the pay period, with a dashed line for staying on target. There is one for the total and one for each category. Choose it in the settings, under Display. It works on black and white watches too.
- The settings show the graph you have chosen, at the top of Display. Swipe it to go from the total to each category. It uses your own spends, and changes as you change the settings.
- Correct or add names for where and what in the settings, under Input. A correction changes your past spends too, and is used whenever the watch hears the old name again.
- The settings open on Display, which is now the first tab.
- The progress ring has a white middle for every category. What you have spent is twice as thick as before, reaching in towards the middle, and the green or red is as thick as the rest of the ring.
- On the donut of your budget, the slice you pick is now thicker, and reaches towards the middle. The others stay as they are, where they used to get thinner.
- The donut of your spending works the same way, and shows how much of the total each slice is. It no longer has a list of names in the middle.
- Saving the settings no longer closes them. This needs version 2 of the Pebble phone app.

## 2.8.0

- The graph of the total can be a donut, with a slice for each category. The whole ring is either your budget or what you have spent. Up and Down go round the slices of your budget, or scroll the names of what you have spent on. Choose it in the settings, under Display. Black and white watches don't have the donuts.
- A new setting under Display leaves out the graphs of categories with no target.
- The category graphs no longer have a thin white circle between the middle and the ring.
- The green and red parts of the ring are as deep as the marks for the days, with white inside them, so they are easier to tell apart from the category's colour.
- Each colour now belongs to a place in the category list, in an order that keeps neighbouring colours easy to tell apart. The order stays the same when you move categories, so you no longer choose a colour for each one.

## 2.4.0

- The highlight bar in the category list is the colour of the category, and stays that colour when you choose how to split the spend.
- In each category's graph, the middle and the spent part of the ring are the category's colour, in place of white and yellow. The total has a white middle and a dark grey ring.
- When you go over a target, its graph says so in a sentence, such as "Eating out is £24.00 over the budget of £100.00".
- Categories can't be red or green any more, because the graphs use those. One that was gets a new colour, which you can change in the settings.
- When you go over a target, the red part of the ring carries on past the top to show how far over you are.
- Category names can be up to 10 characters, so they no longer shrink on the watch. A longer one ends in dots until you shorten it, which the settings page asks for the next time you save. In the original list, Entertainment is now Leisure.

## 2.1.0

- Sort the categories in the settings by name, target, what you spent in the last month, or the number of spends in the last month, 3 months or year. The watch's list and graphs use the same order. Dragging still works.
- Each category has a colour, chosen in the settings. The watch doesn't use them yet.
- The settings page has three tabs: Input for categories and what the watch asks, Display for what the watch shows, and Export for your spends. Save stays at the bottom of the screen and lights up when there is something to save, and the explanations open with a tap.
- Hold a category anywhere to drag it, not just by its handle. The one you are holding is highlighted.
- The settings page goes dark when the phone does.

## 2.0.0

This completes the watch side of the app as it was first planned.

- Graphs on the watch: a ring for the total and for each category shows what you have spent in this pay period against its target. Press Select on 0.00 pence to open them, and Up or Down to turn to the next one.
- The menu with Undo last now opens from the graphs, with Select.

## 1.8.1

- The original Pebble and Pebble Steel are no longer supported. They have little memory and no microphone.
- Spends waiting for the phone are sent with far less work by the watch.
- The code is split into smaller files. The README lists them.

## 1.8.0

- Set your pay day in the app's settings: monthly, weekly, every 2 weeks or every 4 weeks. Budget periods run from one pay day to the next.
- The categories are now a table, with a target for each one and what you have spent this period. Drag the rows to change the order.
- Renaming a category renames it on past spends too.
- New original categories. A list you have already saved stays as it is; Reset categories switches to the new one.
- Delete all spending history, at the bottom of the settings.
- Where and What are NA in the CSV for spends that have no answer.

## 1.7.0

- The watch can ask where you spent the money and what you bought. You say the answers, and they go in the CSV. Each question has its own setting, and both are off to start with.

## 1.6.0

- Pressing Select on 0.00 pence opens a new menu.
- Undo last, in that menu, removes the last spend from the watch and the phone.

## 1.5.0

- Split a spend up to 10 ways. Turn it on in the app's settings on the phone.
- The CSV uses the same layout as BudgetingApp's export, with the full cost and your share.
- The total counts only your share of split spends.

## 1.4.0

- Set your own categories in the app's settings on the phone.
- The category list opens at the bottom, so you can carry on pressing Up after setting the amount.

## 1.3.0

- The app adapts to every Pebble screen: round, rectangular, colour, and black and white.

## 1.2.1

- The ring reaches the very edge of the screen, without a thin line around it.

## 1.2.0

- The app has its own icon in the watch's app menu.

## 1.1.1

- The app's name on the watch is now Oh Budget It!

## 1.1.0

- A coloured ring around the amount fills as it goes up, and starts again in a new colour at 1, 10, 100 and 1,000 pounds.
- Hold a button to speed up: after 2 seconds it counts faster, and faster still for bigger amounts.
- The category list lines up on the left, like the watch's own menu. Its highlight bar is the colour of the ring.
- Text follows the watch's Text Size setting, except the amount itself. On Larger, the category list and Saved screen use extra-big text.
- The number bounces and the highlight box slides, in the style of Timer+.

## 1.0.0

First version, for the Pebble Round 2.

- Record an amount and a category on the watch.
- Hold up to 30 spends on the watch while the phone is away.
- See the total and copy all spends as CSV from the phone settings page.
