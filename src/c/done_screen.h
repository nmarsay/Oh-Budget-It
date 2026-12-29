#pragma once
#include <pebble.h>

// The last screen, with three lines that say what happened. The app closes soon after it. If it
// went ok, the third line is the category's name.

#define DONE_TEXT_SIZE 64

void done_screen_open(bool ok, const char *text);

// Closes the app sooner, once the phone has everything
void done_screen_all_sent(void);
