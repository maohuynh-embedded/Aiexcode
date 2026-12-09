### Minimal app layout
```
app/
  CMakeLists.txt   # cmake_minimum_required(VERSION 3.20) find_package(Zephyr REQUIRED HINTS $ENV{ZEPHYR_BASE}) project(app) target_sources(app PRIVATE src/main.c)
  prj.conf
  boards/nucleo_f429zi.overlay
  src/main.c
```
### GPIO blink with devicetree
```c
#include <zephyr/kernel.h>
#include <zephyr/drivers/gpio.h>
static const struct gpio_dt_spec led = GPIO_DT_SPEC_GET(DT_ALIAS(led0), gpios);
int main(void) {
    if (!gpio_is_ready_dt(&led)) return 0;
    gpio_pin_configure_dt(&led, GPIO_OUTPUT_ACTIVE);
    for (;;) { gpio_pin_toggle_dt(&led); k_msleep(500); }
}
```
### Work queue from an ISR
```c
static void handler(struct k_work *w) { process_sample(); }
K_WORK_DEFINE(sample_work, handler);
void sensor_isr(const struct device *d, struct gpio_callback *cb, uint32_t pins) { k_work_submit(&sample_work); }
```
### ztest
```c
#include <zephyr/ztest.h>
ZTEST_SUITE(ring, NULL, NULL, NULL, NULL, NULL);
ZTEST(ring, test_push_pop) { ring_push(5); zassert_equal(ring_pop(), 5, "wrong value"); }
```
`west twister -T tests/ring -p native_sim --coverage` (gcov report in twister-out).
