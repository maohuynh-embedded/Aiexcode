#include "temp.h"

int16_t temp_from_adc(int32_t raw)
{
    if (raw < 0) raw = 0;
    if (raw > 4095) raw = 4095;
    return (int16_t)(-40 + (raw * 165) / 4095);
}
