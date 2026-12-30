#pragma once
#include <pebble.h>

// The questions about a spend, answered by speaking to the watch.

void ask_screen_create(void);

// Asks each question that is turned on in the settings, starting from one of them, then calls done.
// Without the phone it does that straight away.
void ask_screen_start(int question, void (*done)(void));

// Listens for the first answer, where, without showing its question. Returns false if it can't.
bool ask_screen_listen(void (*heard)(void));
