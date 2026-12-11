#include <windows.h>
#include <cstdio>
#include <vector>
#include "windowsCommandLine.h"

class Handle {
    HANDLE value_;
public:
    explicit Handle(HANDLE value = nullptr) : value_(value) {}
    ~Handle() { if (value_ && value_ != INVALID_HANDLE_VALUE) CloseHandle(value_); }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
    HANDLE get() const { return value_; }
};

class Attributes {
    std::vector<unsigned char> storage_;
    bool initialized_ = false;
public:
    Attributes() {
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
        storage_.resize(size);
        if (size) initialized_ = InitializeProcThreadAttributeList(get(), 1, 0, &size) != FALSE;
    }
    ~Attributes() { if (initialized_) DeleteProcThreadAttributeList(get()); }
    bool ready() const { return initialized_; }
    LPPROC_THREAD_ATTRIBUTE_LIST get() {
        return reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(storage_.data());
    }
};

static int fail(const char* operation) {
    const DWORD error = GetLastError();
    std::fprintf(stderr, "Cortex process supervisor: %s failed (Windows error %lu)\n", operation, error);
    return 1;
}

int wmain(int argc, wchar_t* argv[]) {
    if (argc < 2) {
        std::fprintf(stderr, "Usage: cortex-process-supervisor.exe <executable> [arguments...]\n");
        return 1;
    }

    // This non-inheritable handle is owned only by this supervisor. Closing it,
    // including when the supervisor is terminated, kills every remaining descendant.
    Handle job(CreateJobObjectW(nullptr, nullptr));
    if (!job.get()) return fail("CreateJobObjectW");
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
    if (!SetInformationJobObject(job.get(), JobObjectExtendedLimitInformation, &limits, sizeof(limits)))
        return fail("SetInformationJobObject");

    Attributes attributes;
    if (!attributes.ready()) return fail("InitializeProcThreadAttributeList");
    HANDLE jobs[] = { job.get() };
    if (!UpdateProcThreadAttribute(attributes.get(), 0, PROC_THREAD_ATTRIBUTE_JOB_LIST,
                                  jobs, sizeof(jobs), nullptr, nullptr))
        return fail("UpdateProcThreadAttribute");

    STARTUPINFOEXW startup{};
    startup.StartupInfo.cb = sizeof(startup);
    startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    startup.StartupInfo.hStdInput = GetStdHandle(STD_INPUT_HANDLE);
    startup.StartupInfo.hStdOutput = GetStdHandle(STD_OUTPUT_HANDLE);
    startup.StartupInfo.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    startup.lpAttributeList = attributes.get();
    PROCESS_INFORMATION process{};
    auto command = windowsCommandLine(argc, argv, 1);
    // JOB_LIST attaches ownership as part of CreateProcessW, before any target
    // code can execute. No assign-after-spawn race or PID-based ownership exists.
    constexpr DWORD flags = CREATE_NO_WINDOW | CREATE_SUSPENDED |
                            EXTENDED_STARTUPINFO_PRESENT | BELOW_NORMAL_PRIORITY_CLASS;
    if (!CreateProcessW(argv[1], command.data(), nullptr, nullptr, TRUE, flags,
                        nullptr, nullptr, &startup.StartupInfo, &process))
        return fail("CreateProcessW");
    Handle child(process.hProcess), thread(process.hThread);
    if (ResumeThread(thread.get()) == static_cast<DWORD>(-1)) return fail("ResumeThread");
    if (WaitForSingleObject(child.get(), INFINITE) != WAIT_OBJECT_0) return fail("WaitForSingleObject");
    DWORD code = 1;
    if (!GetExitCodeProcess(child.get(), &code)) return fail("GetExitCodeProcess");
    return static_cast<int>(code);
}
