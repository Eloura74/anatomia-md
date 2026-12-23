#pragma once
// Visites guidees : "@titre", "=source", puis "structure;structure | texte". Sans Unreal.
#include <sstream>
#include <string>
#include <vector>

namespace anatomia {

struct TourStep { std::vector<std::string> names; std::string text; };
struct Tour { std::string title, source; std::vector<TourStep> steps; };

inline std::string Trim(const std::string& s) {
    const size_t a = s.find_first_not_of(" \t\r");
    return a == std::string::npos ? std::string() : s.substr(a, s.find_last_not_of(" \t\r") - a + 1);
}

inline std::vector<Tour> ParseTours(const std::string& data) {
    std::vector<Tour> tours;
    std::istringstream in(data);
    std::string raw;
    while (std::getline(in, raw)) {
        const std::string line = Trim(raw);
        if (line.empty() || line[0] == ';') continue;
        if (line[0] == '@') { tours.push_back({Trim(line.substr(1)), "", {}}); continue; }
        if (tours.empty()) continue;
        if (line[0] == '=') {
            std::string& source = tours.back().source;
            source += (source.empty() ? "" : "\n") + Trim(line.substr(1));
            continue;
        }
        const size_t bar = line.find('|');
        if (bar == std::string::npos) continue;
        TourStep step;
        step.text = Trim(line.substr(bar + 1));
        std::istringstream names(line.substr(0, bar));
        std::string name;
        while (std::getline(names, name, ';'))
            if (!Trim(name).empty()) step.names.push_back(Trim(name));
        if (!step.names.empty()) tours.back().steps.push_back(step);
    }
    return tours;
}

} // namespace anatomia
