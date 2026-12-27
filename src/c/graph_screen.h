#pragma once

// A ring for the total and for each category, showing what has been spent in this pay period.
// Up and Down go round them, and Select opens the options menu.

void graph_screen_create(void);
void graph_screen_open(void);

// Shows new numbers or categories, if the screen is open when they arrive from the phone
void graph_screen_refresh(void);
