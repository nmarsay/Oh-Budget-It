#pragma once

// Messages to and from the phone. The other end is src/pkjs/index.js.

void phone_open(void);

// Sends the first spend in the queue. The rest follow as each one arrives.
void phone_send_next(void);

// Asks the phone about the new spend, if where is asked first. where_answer() gets the answer.
typedef enum { CHECK_NOTHING, CHECK_WHERE, CHECK_CATEGORY, CHECK_WHAT } PhoneCheck;
void phone_check(PhoneCheck check);
