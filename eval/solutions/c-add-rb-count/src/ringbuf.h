#ifndef RINGBUF_H
#define RINGBUF_H
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

typedef struct {
    uint8_t *buf;
    size_t cap;
    size_t head;
    size_t tail;
    size_t count;
} ringbuf_t;

void rb_init(ringbuf_t *rb, uint8_t *storage, size_t cap);
bool rb_push(ringbuf_t *rb, uint8_t v);
bool rb_pop(ringbuf_t *rb, uint8_t *out);
size_t rb_count(const ringbuf_t *rb);

#endif
