#pragma once
#include <pebble.h>

// Adding a spend by where it was, when that is turned on in the settings. It starts with a list of
// the most used shops. The phone knows every shop, so it checks the ones that are said, and works
// out what is usually bought there and the category.

void where_screen_create(void);
void where_screen_open(void);

// The list from the phone, with a new line between the shops
void where_set_shops(const char *text);

// The phone's answer to a check. The text is the shop, the category, or a list of what is usually
// bought, like the one of the shops.
void where_answer(int check, const char *text, int sure);
