#include "currency.h"
#include "storage_keys.h"

#define PART_SIZE 12  // the longest is 8 letters
typedef struct { char parts[CURRENCY_PARTS][PART_SIZE]; } Currency;
static Currency s_currency = {{"£", "Pounds", "Pence", "pence", "0"}};

void currency_load(void) {
  Currency saved;
  if (persist_read_data(KEY_CURRENCY, &saved, sizeof(saved)) == sizeof(saved)) s_currency = saved;
}

bool currency_set(const char *text) {
  Currency new;
  memset(&new, 0, sizeof(new));
  int part = 0, length = 0;
  for (; *text; text++) {
    if (*text == '|') {
      if (++part == CURRENCY_PARTS) return false;
      length = 0;
    } else if (length < PART_SIZE - 1) new.parts[part][length++] = *text;
  }
  if (part != CURRENCY_PARTS - 1 || memcmp(&new, &s_currency, sizeof(new)) == 0) return false;
  s_currency = new;
  persist_write_data(KEY_CURRENCY, &new, sizeof(new));
  return true;
}

const char *currency_text(CurrencyPart part) { return s_currency.parts[part]; }
bool currency_is_whole(void) { return s_currency.parts[CURRENCY_WHOLE][0] == '1'; }

void money_write(char text[MONEY_SIZE], int amount) {
  const char *symbol = currency_text(CURRENCY_SYMBOL);
  if (currency_is_whole()) snprintf(text, MONEY_SIZE, "%s%d", symbol, amount);
  else snprintf(text, MONEY_SIZE, "%s%d.%02d", symbol, amount / 100, abs(amount % 100));
}
