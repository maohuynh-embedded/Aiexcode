#include <stdio.h>
#include "ringbuf.h"
#include "temp.h"

#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)

int main(void)
{
    uint8_t s[4];
    ringbuf_t rb;
    uint8_t v = 0;
    ringbuf_init(&rb, s, sizeof s);
    CHECK(rb_push(&rb, 7));
    CHECK(rb_pop(&rb, &v));
    CHECK(v == 7);
    CHECK(!rb_pop(&rb, &v));
    CHECK(temp_from_adc(0) == -40);
    CHECK(temp_from_adc(4095) == 125);
    return 0;
}
