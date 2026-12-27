#pragma once
#include <pebble.h>

// Draws the amount being entered, with a coloured ring around it that fills as
// the amount goes up.

Layer *amount_view_create(GRect frame);

// Converts a size on the Round 2 to one for this screen. Call it after creating the view.
int amount_view_scale(int size);

// Show a new amount. The highlight box sits on the pence or the pounds.
void amount_view_set(int pounds, int pence, bool editing_pence);

// Bounce the highlighted number up (dir > 0) or down (dir < 0).
void amount_view_bounce(int dir);

// The ring's colour for the amount shown, and a text colour that is readable on it.
GColor amount_view_ring_color(void);
GColor amount_view_text_color(void);

// The time in milliseconds, for timing animations and button holds.
int64_t now_ms(void);
