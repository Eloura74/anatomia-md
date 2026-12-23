#pragma once
// Lecture des donnees BodyParts3D (OBJ en mm, Z vers le haut) sans dependance Unreal.
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <vector>
#include "Anatomy/Atlas.h"

namespace anatomia {

struct Vec3 { double x, y, z; };
struct Mesh { std::vector<Vec3> positions, normals; std::vector<int> indices; };

// Sortie en cm, repere main gauche d'Unreal : Y est inverse pour ne pas
// obtenir une image en miroir. L'ordre des sommets est alors conserve.
inline Mesh ParseObj(const std::string& text) {
    Mesh m;
    std::istringstream in(text);
    std::string line, tag, token;
    while (std::getline(in, line)) {
        std::istringstream ls(line);
        if (!(ls >> tag)) continue;
        if (tag == "v") {
            Vec3 p{0, 0, 0};
            if (ls >> p.x >> p.y >> p.z) m.positions.push_back({p.x * 0.1, -p.y * 0.1, p.z * 0.1});
        } else if (tag == "f") {
            std::vector<int> face;
            const int count = static_cast<int>(m.positions.size());
            while (ls >> token) {
                int i = std::atoi(token.c_str());
                i = i < 0 ? count + i : i - 1;
                if (i >= 0 && i < count) face.push_back(i);
            }
            for (size_t k = 2; k < face.size(); ++k) {
                m.indices.push_back(face[0]);
                m.indices.push_back(face[k - 1]);
                m.indices.push_back(face[k]);
            }
        }
    }
    m.normals.assign(m.positions.size(), {0, 0, 0});
    for (size_t t = 0; t + 2 < m.indices.size(); t += 3) {
        const Vec3 a = m.positions[m.indices[t]], b = m.positions[m.indices[t + 1]], c = m.positions[m.indices[t + 2]];
        const Vec3 u{b.x - a.x, b.y - a.y, b.z - a.z}, v{c.x - a.x, c.y - a.y, c.z - a.z};
        // Signe inverse du produit vectoriel habituel a cause du miroir en Y.
        const Vec3 n{u.z * v.y - u.y * v.z, u.x * v.z - u.z * v.x, u.y * v.x - u.x * v.y};
        for (int k = 0; k < 3; ++k) {
            Vec3& s = m.normals[m.indices[t + k]];
            s = {s.x + n.x, s.y + n.y, s.z + n.z};
        }
    }
    for (Vec3& n : m.normals) {
        const double len = std::sqrt(n.x * n.x + n.y * n.y + n.z * n.z);
        if (len > 0) n = {n.x / len, n.y / len, n.z / len};
    }
    return m;
}

struct Concept { std::string id, name; std::set<std::string> elements; };

// partof_element_parts.txt : concept id, nom, identifiant de l'element (tabulations).
inline std::vector<Concept> ParseElementParts(const std::string& text) {
    std::map<std::string, Concept> byId;
    std::istringstream in(text);
    std::string line;
    while (std::getline(in, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        const size_t a = line.find('\t');
        const size_t b = a == std::string::npos ? a : line.find('\t', a + 1);
        if (b == std::string::npos || line.compare(0, 3, "FMA") != 0) continue;
        Concept& c = byId[line.substr(0, a)];
        c.id = line.substr(0, a);
        c.name = line.substr(a + 1, b - a - 1);
        c.elements.insert(line.substr(b + 1));
    }
    std::vector<Concept> out;
    for (auto& kv : byId) out.push_back(kv.second);
    // Du plus precis au plus large.
    std::stable_sort(out.begin(), out.end(), [](const Concept& x, const Concept& y) {
        return x.elements.size() < y.elements.size();
    });
    return out;
}

// Index du plus petit concept qui contient strictement la selection, ou -1.
inline int Broader(const std::vector<Concept>& sorted, const std::set<std::string>& selection) {
    for (size_t i = 0; i < sorted.size(); ++i) {
        const auto& e = sorted[i].elements;
        if (e.size() > selection.size() &&
            std::includes(e.begin(), e.end(), selection.begin(), selection.end()))
            return static_cast<int>(i);
    }
    return -1;
}

enum class Tissue { Other, Artery, Vein, Nerve, Muscle, Bone, Skin };

// Couleur conventionnelle deduite du nom anglais : indicative, pas une validation.
inline Tissue GuessTissue(const std::string& name) {
    std::string s = " " + Fold(name) + " ";
    auto has = [&s](const char* w) { return s.find(std::string(" ") + w + " ") != std::string::npos; };
    if (has("artery") || has("aorta")) return Tissue::Artery;
    if (has("vein") || has("vena")) return Tissue::Vein;
    if (has("nerve") || has("brain") || has("ganglion") || has("gyrus") || has("spinal cord")) return Tissue::Nerve;
    if (has("muscle")) return Tissue::Muscle;
    if (has("bone") || has("vertebra") || has("rib") || has("femur") || has("tibia") || has("fibula") ||
        has("humerus") || has("radius") || has("ulna") || has("scapula") || has("clavicle") ||
        has("sternum") || has("mandible") || has("phalanx")) return Tissue::Bone;
    if (has("skin")) return Tissue::Skin;
    return Tissue::Other;
}

} // namespace anatomia
