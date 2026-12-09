#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "crc8.h"
int main(void){const uint8_t d[]="123456789";CHECK(crc8(d,9)==0xF4);CHECK(crc8(d,0)==0);return 0;}
