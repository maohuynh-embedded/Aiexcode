### Typical test case structure (as in a generated Cantata script; check macro names in your version)
```c
void test_Can_Send_ok(int doIt)
{
    if (doIt) {
        /* Test case data declarations */
        Std_ReturnType returnValue;
        uint8_t data[2] = {0x11, 0x22};
        /* Set global data */
        initialise_global_data();
        /* Set expected values for global data checks */
        initialise_expected_global_data();

        START_TEST("1: Can_Send_ok", "SWR-CAN-012: frame queued when bus is idle");

        /* Expected call sequence: one call to each stub/isolate, in order */
        EXPECTED_CALLS("Can_IsBusIdle#1;CanDrv_Write#1");

        /* Call SUT */
        returnValue = Can_Send(0x123u, data, 2u);

        /* Test case checks */
        CHECK_U_INT(returnValue, E_OK);
        CHECK_MEMORY("tx buffer", txBuffer, data, sizeof(data));
        /* Checks on global data */
        check_global_data();

        END_CALLS();
        END_TEST();
    }
}
```
Stub/isolate bodies are generated per function with an instance switch (`IF_INSTANCE("1") { CHECK_U_INT(id, 0x123u); return E_OK; }` style) — set the return value and parameter checks per instance.

### Good practice
- One SUT function per test case group; name = function + scenario; description starts with the requirement ID.
- Reset globals in every test (generated `initialise_global_data`).
- Prefer isolates over modifying production code; wrappers when the real call must still happen (e.g. hardware register access on target).
- Coverage targets as rule sets so the run FAILS when coverage drops.
- Run from the command line in CI (Cantata Makefile: `make -f cantpp.mak` style generated makefiles) and archive the XML/HTML reports with the build.

### Mapping to other tools
| Cantata | Unity/CMock | GoogleTest/GMock |
|---|---|---|
| Stub/Isolate | CMock mock (`Func_ExpectAndReturn`) | `MOCK_METHOD` + `EXPECT_CALL` |
| Wrapper | CMock `Func_StubWithCallback` | `WillOnce(Invoke(...))` |
| Expected calls | strict mock order | `InSequence` |
| CHECK_U_INT | `TEST_ASSERT_EQUAL_UINT` | `EXPECT_EQ` |
