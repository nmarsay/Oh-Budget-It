#pragma once
#include <pebble.h>

// Answers that are spoken to the watch, and the screen that asks what was bought.

void ask_screen_create(void);

// Asks what was bought, if that is turned on in the settings, then calls done. Without the phone
// it does that straight away.
void ask_screen_start(void (*done)(void));

// Listens for one of the new spend's answers, without a screen of its own, then calls heard.
// Returns false if it can't.
bool ask_screen_listen(char *answer, void (*heard)(void));
