#pragma once

// Messages to and from the phone. The other end is src/pkjs/index.js.

void phone_open(void);

// Sends the first spend in the queue. The rest follow as each one arrives.
void phone_send_next(void);
