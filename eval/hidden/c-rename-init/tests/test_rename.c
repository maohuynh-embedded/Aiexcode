#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "ringbuf.h"
int main(void){uint8_t s[1];ringbuf_t rb;ringbuf_init(&rb,s,1);CHECK(rb_push(&rb,1));return 0;}
