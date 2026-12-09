#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "ringbuf.h"
int main(void){uint8_t s[4];ringbuf_t rb;uint8_t v;rb_init(&rb,s,4);CHECK(rb_count(&rb)==0);rb_push(&rb,1);rb_push(&rb,2);CHECK(rb_count(&rb)==2);rb_pop(&rb,&v);CHECK(rb_count(&rb)==1);return 0;}
