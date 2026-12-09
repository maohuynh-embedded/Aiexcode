#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "crc8.h"
int main(void){const uint8_t z[1]={0};CHECK(crc8(z,0)==0);CHECK(crc8(z,1)==0);return 0;}
