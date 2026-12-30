#pragma once
#include <pebble.h>

// The currency, which is chosen on the settings page. Pounds until the phone says otherwise.

void currency_load(void);
// Takes the currency from the phone. Returns true if it is new.
bool currency_set(const char *text);

// What the two parts of an amount are called. Some currencies have no pence, so their amounts are
// a number of yen, say, and the parts are the hundreds and the last two digits.
typedef enum { CURRENCY_SYMBOL, CURRENCY_MAJOR, CURRENCY_MINOR, CURRENCY_MINOR_LOWER,
               CURRENCY_WHOLE, CURRENCY_PARTS } CurrencyPart;
const char *currency_text(CurrencyPart part);
bool currency_is_whole(void);

// Writes an amount with its symbol, such as £12.34
#define MONEY_SIZE 20
void money_write(char text[MONEY_SIZE], int amount);
