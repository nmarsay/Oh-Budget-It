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

// Settings that are on or off, by their key in storage_keys.h
bool setting_is_on(int key);
void setting_turn(int key, bool on);
