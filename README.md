# Oh Budget It!

Sometimes you just think Oh Budget It!

With all these digital transactions, it's just too easy to get carried away and spend all our money. Which is exactly what they want! We could go back to using cash to feel how much we're spending, but that's a faff, and now my favourite barista won't let me pay for my extra large mocha choca bubbly flat white tea with cash.

So I said Oh Budget It! And vibe coded this app for us. With it you can quickly record every spend you make on your watch, helping you to feel how much you're spending. And with the targets and graphs you can see how much you're spending. You can even export it as a CSV file and do your own analysis, if you want to really dig into your spending habits.

There are two approaches to recording. Categories only, which assigns a category to each spend (e.g. shopping, groceries, entertainment). Or, for maximum detail, you can record where and what you paid for and then select a category. The maximum detail approach has built-in voice and prediction algorithms to speed up recording spends once it's learnt where you shop the most. Plus, if you split spends a lot, you can enable the option to split 2-10 ways.

For viewing how much you have spent so far, you can set your budget window based on your pay day. And there are 4 different graphs to choose from (2 for black and white watches).

You can also add subscriptions in the phone's settings page, add to or edit the last month's spending history, change your currency, and undo the last spend on the watch.

## Controls

- **Add a spend:** Up and Down set the amount (hold to speed up), Select confirms.
- **See your graphs:** on 0.00, press Select twice. Up and Down move through them.
- **Undo the last spend:** from the graphs, press Select, then choose Undo last. Select removes the spend, Back cancels.
- **Settings:** open the app's settings in the Pebble app on your phone.

## Good to know

- Your spending history is only on your phone, so save the CSV now and then. Removing the app may erase it.
- Without the phone, the watch holds up to 30 spends and sends them the next time you open the app with the phone connected. Speaking a where or what needs the phone.
- Changing the currency doesn't convert anything: £12.34 becomes $12.34.
- Saving the CSV as a file needs version 2 or later of the Pebble phone app.
- It works on every Pebble except the original and the Pebble Steel. It is made for the Round 2, and has only been tried in the emulator on the others.

The [guide](docs/guide.md) explains every setting and graph in full.

## For developers

- The watch's code is C, in `src/c`. The phone's is JavaScript, in `src/pkjs`. The guide says [what each file does](docs/guide.md#how-the-code-is-organised).
- To build it, import this repository into [CloudPebble](https://cloudpebble.repebble.com) and choose **Build & Run**.
- `main` always builds. Changes are made on their own branches, and [CHANGELOG.md](CHANGELOG.md) lists each version.

## Acknowledgements

The user interface was inspired by [Timer+](https://github.com/YclepticStudios/pebble-timer-plus) by Eric Phillips, and I have used some of their code to implement it.

The idea for the app was partly inspired by my friend Ben, who had been doing this budgeting approach using a Google Sheet for a long time, to much frustration.

I vibe coded this using Claude Code. I have only a small amount of knowledge about coding, so I am very sorry to anyone that tries to play with the code, as it's probably indecipherable to a human. If you're feeling brave, it's all here.

## Licence

Oh Budget It! is released under the MIT License; see [LICENSE](LICENSE). The code that draws the ring, and the way it is sized for different screens, are adapted from Timer+, and the animations are modelled on it. Timer+ is used under the MIT License, and its copyright notice is in [licenses/timer-plus.txt](licenses/timer-plus.txt).
