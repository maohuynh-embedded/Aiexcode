#include "temp.h"

int16_t temp_from_adc(int32_t raw)
{
    return (int16_t)(-40 + (raw * 165) / 4095);
}
