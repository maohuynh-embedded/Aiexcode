# Unity / CMock / Ceedling reference

## project.yml (minimal)
```yaml
:project:
  :build_root: build
  :test_file_prefix: test_
:paths:
  :test: [test/**]
  :source: [src/**]
  :include: [inc/**]
:defines:
  :test: [UNIT_TEST]
:cmock:
  :mock_prefix: mock_
  :plugins: [ignore, ignore_arg, expect_any_args, return_thru_ptr, callback]
  :treat_externs: :include
:plugins:
  :enabled: [gcov, report_tests_pretty_stdout, junit_tests_report]
```
(Ceedling 1.x renamed some plugins, e.g. `report_tests_log_factory`; follow the version installed: `ceedling version`.)

## test/test_temp_sensor.c
```c
#include "unity.h"
#include "temp_sensor.h"
#include "mock_adc.h"      /* CMock builds this from adc.h */

void setUp(void)    { temp_sensor_init(); }
void tearDown(void) {}

void test_read_celsius_converts_raw_value(void)
{
    adc_read_ExpectAndReturn(ADC_CH_TEMP, 2048u);
    TEST_ASSERT_EQUAL_INT16(25, temp_sensor_read_c());
}

void test_read_returns_error_when_adc_fails(void)
{
    adc_read_ExpectAndReturn(ADC_CH_TEMP, ADC_ERROR);
    TEST_ASSERT_EQUAL_INT16(TEMP_INVALID, temp_sensor_read_c());
}

void test_out_parameter_via_return_thru_ptr(void)
{
    uint16_t raw = 1000u;
    adc_get_Expect(ADC_CH_TEMP, NULL);
    adc_get_IgnoreArg_out();
    adc_get_ReturnThruPtr_out(&raw);
    TEST_ASSERT_TRUE(temp_sensor_sample());
}
```

## Hand-written runner (no Ceedling)
```c
int main(void)
{
    UNITY_BEGIN();
    RUN_TEST(test_read_celsius_converts_raw_value);
    RUN_TEST(test_read_returns_error_when_adc_fails);
    return UNITY_END();
}
```
Build: `gcc -Iunity/src -Isrc unity/src/unity.c src/temp_sensor.c test/fake_adc.c test/test_temp_sensor.c -o ut && ./ut`.

## Registers on the host
```c
/* hw.h */
#ifdef UNIT_TEST
extern volatile uint32_t fake_regs[64];
#define GPIOA_ODR (fake_regs[5])
#else
#define GPIOA_ODR (*(volatile uint32_t *)0x40020014u)
#endif
```

## On target
Unity also runs on the MCU: redirect `UNITY_OUTPUT_CHAR` to a UART/RTT putchar and parse the `x Tests y Failures` summary line in CI.
