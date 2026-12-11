#include <windows.h>
#include <cstdio>
#include "windowsCommandLine.h"

// A real wrapper that exits while its descendant still owns inherited pipes.
// Unlike node.exe, it does not create an additional libuv job for its child.
int wmain(int argc, wchar_t* argv[]) {
    if (argc != 3) return 1;
    auto command = quoteWindowsArgument(argv[1]) +
        L" -e " + quoteWindowsArgument(L"setInterval(()=>{},1000)");
    STARTUPINFOW startup{};
    startup.cb = sizeof(startup);
    startup.dwFlags = STARTF_USESTDHANDLES;
    startup.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
    startup.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
    startup.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    PROCESS_INFORMATION child{};
    if (!CreateProcessW(argv[1], command.data(), nullptr, nullptr, TRUE,
                        CREATE_NO_WINDOW, nullptr, nullptr, &startup, &child)) return 1;
    std::printf("descendant:%lu\n", child.dwProcessId);
    std::fflush(stdout);
    CloseHandle(child.hThread);
    CloseHandle(child.hProcess);
    if (argv[2][0] == L'1') Sleep(INFINITE);
    return 17;
}
