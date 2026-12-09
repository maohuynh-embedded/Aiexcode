#include <stdio.h>
#define CHECK(c) do { if (!(c)) { printf("FAIL %s:%d %s\n", __FILE__, __LINE__, #c); return 1; } } while (0)
#include "temp.h"
int main(void){CHECK(temp_from_adc(-100)==-40);CHECK(temp_from_adc(9000)==125);CHECK(temp_from_adc(2048)==42);return 0;}
