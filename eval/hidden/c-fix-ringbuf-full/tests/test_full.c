#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "ringbuf.h"
int main(void){uint8_t s[2];ringbuf_t rb;uint8_t v;rb_init(&rb,s,2);CHECK(rb_push(&rb,1));CHECK(rb_push(&rb,2));CHECK(!rb_push(&rb,3));CHECK(rb_pop(&rb,&v)&&v==1);CHECK(rb_pop(&rb,&v)&&v==2);return 0;}
