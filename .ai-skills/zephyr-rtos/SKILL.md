---
name: zephyr-rtos
description: Zephyr RTOS: west, CMake, Kconfig (prj.conf), devicetree and overlays, drivers API, threads, work queues, logging, shell, ztest and twister, debugging builds; lập trình Zephyr, devicetree, Kconfig
languages: [c, cpp]
---
**Workspace**: `west init -m <manifest>`, `west update`, `west build -b <board> app -p auto`, `west flash`, `west debug` (gdb via J-Link/OpenOCD/pyOCD), `west build -t menuconfig` / `-t guiconfig`.

**Configuration**:
- Kconfig in `prj.conf` (`CONFIG_GPIO=y`, `CONFIG_LOG=y`, `CONFIG_MAIN_STACK_SIZE=2048`); board-specific `boards/<board>.conf`. Check the final value in `build/zephyr/.config`.
- Devicetree: hardware in `boards/<board>.overlay` (`&i2c0 { status = "okay"; sensor@48 { compatible = "ti,tmp116"; reg = <0x48>; }; };`); generated result in `build/zephyr/zephyr.dts`. In code: `DEVICE_DT_GET(DT_NODELABEL(i2c0))`, `GPIO_DT_SPEC_GET(DT_ALIAS(led0), gpios)`, always `device_is_ready(dev)`.

**Concurrency**: `K_THREAD_DEFINE`, `k_msgq`, `k_sem`, `k_mutex`, `k_work` (system work queue for deferred ISR work), `k_timer`; ISR-safe calls only from ISRs (`k_sem_give`, `k_msgq_put` with `K_NO_WAIT`).

**Debug**:
- Build errors: first error; devicetree errors name the node/property — compare with the binding YAML (`dts/bindings`). "undefined reference to `__device_dts_ord_N`" → the node is disabled or the driver's Kconfig is off.
- Runtime: `LOG_MODULE_REGISTER(app, LOG_LEVEL_DBG)`, `LOG_INF/ERR`; `CONFIG_SHELL=y` for live commands; `CONFIG_THREAD_ANALYZER=y` for stack usage; `CONFIG_STACK_SENTINEL`/`CONFIG_MPU_STACK_GUARD` for overflows; fault dump shows the faulting PC → `addr2line -e build/zephyr/zephyr.elf 0x...`.

**Tests**: ztest (`ZTEST_SUITE`, `ZTEST`, `zassert_equal`) run with twister: `west twister -T tests/ -p native_sim` (host) or on hardware with `--device-testing`.
