# Oh Budget It

A manual budgeting app for Pebble watches, designed on the Round 2. Record an amount and a category on the watch; the phone keeps the history.

## Using it

1. Set the pounds with Up/Down, then press Select.
2. Set the pence, then press Select.
3. Pick a category. The list opens at the bottom, so keep pressing Up to move through it. The spend is saved and sent to the phone.

Hold Up or Down to change the amount quickly. It speeds up after 2 seconds, and goes faster for bigger amounts. The speeds are in `hold_speed` in `src/c/main.c`.

If the phone isn't connected, the watch holds up to 30 spends and sends them the next time the app is opened with the phone connected.

To see your total and copy your spends as CSV, open the app's settings in the Pebble phone app. The history is stored only on the phone, so removing the app may erase it.

## Changing the categories

Open the app on the watch, then open its settings in the Pebble phone app. Type the categories with a comma between each one and press Save. The watch shows the list upside down: your first category is at the bottom, where the list opens, and Up moves to the next.

You can have up to 20 categories, with up to 23 letters in each name. Saving an empty box brings back the original list. Changing the list doesn't change spends you have already saved.

The original list is `DEFAULT_CATS`, in both `src/c/main.c` and `src/pkjs/index.js`.

## The ring

The ring fills as the amount goes up, then empties and changes colour at 1, 10, 100 and 1,000 pounds: blue, green, amber, red, black. The highlight bar in the category list is the same colour. The most you can enter is 9,999.99. To change the steps or colours, edit the `BANDS` list at the top of `src/c/amount_view.c`. On black and white watches the ring is black on white, whatever the amount.

## Other watches

The app builds for every Pebble. Sizes in the code are for the Round 2 (`gabbro`), and `amount_view_scale()` converts them for other screens, so use it for any new layout. Text that is too wide for a screen steps down a size.

The other watches have only been tested in the emulator. To stop supporting one, remove it from `targetPlatforms` in `package.json`.

## Text size

Everything except the amount follows the watch's setting in Settings > Display > Text Size. On the Round 2, the category list uses the same row sizes as the watch's app menu, and the same text size except on Larger, where it is one step bigger. The sizes are in the `TEXT_SMALL`, `TEXT_MEDIUM` and `TEXT_LARGE` lists in `src/c/main.c`.

## The icon

`design/icon.svg` is the drawing, made in Inkscape. After changing it, export the page as a 25 x 25 PNG with antialiasing off to `resources/images/icon.png`.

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
