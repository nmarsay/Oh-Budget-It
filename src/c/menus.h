#pragma once

// The lists the app shows: the categories, how to split a spend, and the options menu.

void menus_create(void);
void menus_open_categories(void);
void menus_open_options(void);

// Shows new categories, if the list is open when they arrive from the phone
void menus_refresh_categories(void);
