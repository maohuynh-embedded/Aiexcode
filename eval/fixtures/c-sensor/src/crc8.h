#ifndef CRC8_H
#define CRC8_H
#include <stddef.h>
#include <stdint.h>

/* CRC-8/SMBUS: polynomial 0x07, init 0x00, no reflection, no final xor. */
uint8_t crc8(const uint8_t *data, size_t len);

#endif
