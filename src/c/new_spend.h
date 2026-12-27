#pragma once
#include "spends.h"

// The spend being entered. Each screen fills in its part: the amount, the category, the
// split, then the answers.
extern QueuedSpend g_new_spend;

// Stores it, then shows that it is saved
void new_spend_save(void);
