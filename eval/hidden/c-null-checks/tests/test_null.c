#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "ringbuf.h"
int main(void){uint8_t s[2];ringbuf_t rb;rb_init(&rb,s,2);CHECK(!rb_push(NULL,1));CHECK(!rb_pop(NULL,s));rb_push(&rb,1);CHECK(!rb_pop(&rb,NULL));return 0;}
