#pragma once
#include <string>

// Quote one CRT/CommandLineToArgvW argument. No shell participates in execution.
inline std::wstring quoteWindowsArgument(const std::wstring& value) {
    std::wstring result = L"\"";
    size_t slashes = 0;
    for (wchar_t ch : value) {
        if (ch == L'\\') {
            ++slashes;
            continue;
        }
        result.append(ch == L'"' ? slashes * 2 + 1 : slashes, L'\\');
        result += ch;
        slashes = 0;
    }
    result.append(slashes * 2, L'\\');
    return result + L'"';
}

inline std::wstring windowsCommandLine(int argc, wchar_t* argv[], int first) {
    std::wstring result;
    for (int i = first; i < argc; ++i) {
        if (!result.empty()) result += L' ';
        result += quoteWindowsArgument(argv[i]);
    }
    return result;
}
