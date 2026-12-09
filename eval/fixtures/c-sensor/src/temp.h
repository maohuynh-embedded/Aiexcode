#ifndef TEMP_H
#define TEMP_H
#include <stdint.h>

/* 12-bit ADC (0..4095) to degrees Celsius: -40 at 0, +125 at 4095 (linear). */
int16_t temp_from_adc(int32_t raw);

#endif
