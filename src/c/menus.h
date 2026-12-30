#pragma once
#include <pebble.h>

// The lists the app shows: the categories, how to split a spend, and the options menu.

void menus_create(void);
void menus_open_categories(void);
void menus_open_options(void);
// Picks this category if the phone is sure of it. If not, opens the list on it.
void menus_guess_category(const char *name, bool sure);

// Shows new categories, if the list is open when they arrive from the phone
void menus_refresh_categories(void);
