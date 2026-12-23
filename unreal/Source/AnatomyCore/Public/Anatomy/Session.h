#pragma once
// Reperes et vues enregistrees : format texte local, sans Unreal.
#include <sstream>
#include <string>
#include <vector>
#include <set>

namespace anatomia {

struct Marker { double x = 0, y = 0, z = 0; std::string text; };

inline std::string SerializeMarkers(const std::vector<Marker>& markers) {
    std::ostringstream out;
    out.precision(10);
    for (const auto& m : markers) {
        std::string text = m.text;
        for (char& c : text)
            if (c == '\t' || c == '\n' || c == '\r') c = ' ';
        out << m.x << '\t' << m.y << '\t' << m.z << '\t' << text << '\n';
    }
    return out.str();
}

// Les lignes invalides sont ignorees.
inline std::vector<Marker> ParseMarkers(const std::string& data) {
    std::vector<Marker> out;
    std::istringstream in(data);
    std::string line;
    while (std::getline(in, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        std::istringstream ls(line);
        Marker m;
        if (!(ls >> m.x >> m.y >> m.z)) continue;
        ls.ignore(1);
        std::getline(ls, m.text);
        out.push_back(m);
    }
    return out;
}

struct ViewState {
    double target[3] = {0, 0, 90};
    double yaw = -90, pitch = 0, distance = 350;
    int layers[8] = {2, 0, 0, 0, 0, 0, 0, 0};
    int clipAxis = 0, clipFlip = 0, ghost = 0;
    double clipPosition = 0.5, clipTilt = 0.5, explode = 0;
    std::set<std::string> hidden;
};

inline std::string SerializeView(const ViewState& v) {
    std::ostringstream out;
    out.precision(10);
    out << "ANATOMIA_VUE 1\n" << v.target[0] << ' ' << v.target[1] << ' ' << v.target[2] << ' '
        << v.yaw << ' ' << v.pitch << ' ' << v.distance << '\n';
    for (int layer : v.layers) out << layer << ' ';
    out << '\n' << v.clipAxis << ' ' << v.clipFlip << ' ' << v.ghost << ' '
        << v.clipPosition << ' ' << v.clipTilt << ' ' << v.explode << '\n';
    for (const auto& id : v.hidden) out << id << '\n';
    return out.str();
}

inline bool ParseView(const std::string& data, ViewState& result) {
    std::istringstream in(data);
    std::string magic;
    int version = 0;
    ViewState v;
    if (!(in >> magic >> version) || magic != "ANATOMIA_VUE" || version != 1) return false;
    in >> v.target[0] >> v.target[1] >> v.target[2] >> v.yaw >> v.pitch >> v.distance;
    for (int& layer : v.layers) in >> layer;
    in >> v.clipAxis >> v.clipFlip >> v.ghost >> v.clipPosition >> v.clipTilt >> v.explode;
    if (!in || v.clipAxis < 0 || v.clipAxis > 3) return false;
    for (int layer : v.layers)
        if (layer < 0 || layer > 2) return false;
    std::string id;
    while (in >> id) v.hidden.insert(id);
    result = v;
    return true;
}

} // namespace anatomia
