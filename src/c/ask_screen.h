#pragma once

// The questions about a spend, answered by speaking to the watch.

void ask_screen_create(void);

// Asks each question that is turned on in the settings, then saves the new spend. Without
// the phone it saves it straight away.
void ask_screen_start(void);
