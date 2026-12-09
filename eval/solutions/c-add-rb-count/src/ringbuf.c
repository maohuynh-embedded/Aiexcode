#include "ringbuf.h"

void rb_init(ringbuf_t *rb, uint8_t *storage, size_t cap)
{
    rb->buf = storage;
    rb->cap = cap;
    rb->head = 0;
    rb->tail = 0;
    rb->count = 0;
}

bool rb_push(ringbuf_t *rb, uint8_t v)
{
    if (rb->count > rb->cap) {
        return false;
    }
    rb->buf[rb->head] = v;
    rb->head = (rb->head + 1) % rb->cap;
    rb->count++;
    return true;
}

bool rb_pop(ringbuf_t *rb, uint8_t *out)
{
    if (rb->count == 0) {
        return false;
    }
    *out = rb->buf[rb->tail];
    rb->tail = (rb->tail + 1) % rb->cap;
    rb->count--;
    return true;
}

size_t rb_count(const ringbuf_t *rb)
{
    return rb->count;
}
