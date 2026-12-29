#pragma once
#include <pebble.h>
#include "spends.h"

// The watch's copy of the settings, which come from the settings page on the phone.

#define MAX_CATS 20           // this and NAME_SIZE are in src/pkjs/settings.js too

void cats_load(void);
int cats_count(void);
const char *cats_name(int item);
// Takes the list from the phone, with commas between the names. Returns true if it is new.
bool cats_set(const char *text);

// A category's colour, and black or white, whichever is easier to read on it. Black and white
// watches always give white on black.
GColor cats_color(int item);
GColor cats_text_color(int item);
// Takes the colours from the phone, one byte for each category. Returns true if they are new.
bool cats_set_colors(const uint8_t *data, int size);

// Settings that are on or off, by their key in storage_keys.h
bool setting_is_on(int key);
void setting_turn(int key, bool on);
