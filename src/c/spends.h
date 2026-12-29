#pragma once
#include <pebble.h>

// The spends stored on the watch: a queue of those the phone hasn't got yet, and a short
// history of the latest ones for undo. The phone keeps the full list.

#define NAME_SIZE 24          // bytes in a category's name, with the one that ends it. Accented letters take two.
#define ANSWER_SIZE 64        // bytes in an answer, with the one that ends it
#define NUM_ANSWERS 2         // where, and what

// New fields go at the end, so spends stored by older versions still load.
// The history holds several of these in one key, so it would need a new key.
// In the queue, a negative split means undo: the phone removes the spend saved at that time.
// Version 1.8.1 and earlier used 0.
typedef struct { int32_t time; int32_t pence; char cat[NAME_SIZE]; int32_t split; } Spend;
typedef struct { Spend spend; char answers[NUM_ANSWERS][ANSWER_SIZE]; } QueuedSpend;

// Your share in pence, to the nearest penny
int spend_share(const Spend *s);

int queue_count(void);
bool queue_add(const QueuedSpend *q);  // false if there is no room
void queue_read(int i, QueuedSpend *q);  // 0 is the one that has waited longest
void queue_remove_first(void);

bool history_exists(void);
bool history_last(Spend *s);           // false if there is none
void history_add(const Spend *s);
void history_remove_last(void);
void history_clear(int32_t time);      // forgets the spends up to a time
