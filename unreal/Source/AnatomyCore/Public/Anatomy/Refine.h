#pragma once
// Lissage d'AFFICHAGE : chaque triangle est divise en quatre et le milieu des aretes douces est
// bombe selon les normales (courbe PN). Les sommets d'origine sont conserves, les aretes vives
// (bords, coupes des vaisseaux) restent vives. Aucun detail anatomique n'est ajoute.
#include <array>
#include <cmath>
#include <map>
#include <numeric>
#include <utility>
#include <vector>
#include "Anatomy/BodyParts.h"

namespace anatomia {

namespace refine_detail {

inline Vec3 Sum(const Vec3& a, const Vec3& b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline Vec3 Minus(const Vec3& a, const Vec3& b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline Vec3 Times(const Vec3& a, double s) { return {a.x * s, a.y * s, a.z * s}; }
inline double Dot(const Vec3& a, const Vec3& b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline Vec3 Unit(const Vec3& a) {
    const double length = std::sqrt(Dot(a, a));
    return length > 0 ? Times(a, 1.0 / length) : Vec3{0, 0, 0};
}

} // namespace refine_detail

// Entree : maillage aux sommets soudes (ParseObj).
inline Mesh Refine(const Mesh& in, double creaseDegrees = 50.0) {
    using namespace refine_detail;
    const size_t faces = in.indices.size() / 3;
    const double limit = std::cos(creaseDegrees * 3.141592653589793 / 180.0);

    // Normales de faces, ponderees par l'aire (meme orientation que ParseObj).
    std::vector<Vec3> area(faces), flat(faces);
    for (size_t f = 0; f < faces; ++f) {
        const Vec3 a = in.positions[in.indices[f * 3]];
        const Vec3 u = Minus(in.positions[in.indices[f * 3 + 1]], a);
        const Vec3 v = Minus(in.positions[in.indices[f * 3 + 2]], a);
        area[f] = {u.z * v.y - u.y * v.z, u.x * v.z - u.z * v.x, u.y * v.x - u.x * v.y};
        flat[f] = Unit(area[f]);
    }

    struct Edge { int count = 0; int face[2] = {-1, -1}; bool sharp = true; };
    std::map<std::pair<int, int>, Edge> edges;
    auto keyOf = [](int a, int b) { return a < b ? std::make_pair(a, b) : std::make_pair(b, a); };
    for (size_t f = 0; f < faces; ++f)
        for (int k = 0; k < 3; ++k) {
            Edge& e = edges[keyOf(in.indices[f * 3 + k], in.indices[f * 3 + (k + 1) % 3])];
            if (e.count < 2) e.face[e.count] = static_cast<int>(f);
            ++e.count;
        }

    // Groupes de lissage : coins de faces relies par une arete douce.
    std::vector<int> group(faces * 3);
    std::iota(group.begin(), group.end(), 0);
    auto find = [&group](int i) {
        while (group[i] != i) i = group[i] = group[group[i]];
        return i;
    };
    auto cornerOf = [&in](int face, int vertex) {
        for (int k = 0; k < 3; ++k)
            if (in.indices[face * 3 + k] == vertex) return face * 3 + k;
        return face * 3;
    };
    for (auto& entry : edges) {
        Edge& e = entry.second;
        e.sharp = e.count != 2 || Dot(flat[e.face[0]], flat[e.face[1]]) < limit;
        if (e.sharp) continue;
        for (int vertex : {entry.first.first, entry.first.second})
            group[find(cornerOf(e.face[0], vertex))] = find(cornerOf(e.face[1], vertex));
    }
    std::vector<Vec3> normals(faces * 3, {0, 0, 0});
    for (size_t c = 0; c < faces * 3; ++c) {
        Vec3& n = normals[find(static_cast<int>(c))];
        n = Sum(n, area[c / 3]);
    }
    for (Vec3& n : normals) n = Unit(n);

    Mesh out;
    std::vector<int> cornerVertex(faces * 3, -1);
    auto corner = [&](int c) {
        const int root = find(c);
        if (cornerVertex[root] < 0) {
            cornerVertex[root] = static_cast<int>(out.positions.size());
            out.positions.push_back(in.positions[in.indices[c]]);
            out.normals.push_back(normals[root]);
        }
        return cornerVertex[root];
    };

    // Un milieu par arete douce ; un par face de part et d'autre d'une arete vive.
    std::map<std::pair<std::pair<int, int>, int>, int> middles;
    auto middle = [&](int f, int k) {
        const int ca = f * 3 + k, cb = f * 3 + (k + 1) % 3;
        const int a = in.indices[ca], b = in.indices[cb];
        const auto key = keyOf(a, b);
        const bool sharp = edges.at(key).sharp;
        const auto found = middles.find({key, sharp ? f : -1});
        if (found != middles.end()) return found->second;
        const Vec3 pa = in.positions[a], pb = in.positions[b];
        const Vec3 na = normals[find(ca)], nb = normals[find(cb)];
        Vec3 p = Times(Sum(pa, pb), 0.5);
        if (!sharp) {
            // Milieu de la courbe cubique PN.
            const Vec3 bend = Sum(Times(na, Dot(Minus(pb, pa), na)), Times(nb, Dot(Minus(pa, pb), nb)));
            p = Minus(p, Times(bend, 0.125));
        }
        const int index = static_cast<int>(out.positions.size());
        out.positions.push_back(p);
        out.normals.push_back(Unit(Sum(na, nb)));
        middles[{key, sharp ? f : -1}] = index;
        return index;
    };

    out.indices.reserve(faces * 12);
    for (size_t face = 0; face < faces; ++face) {
        const int f = static_cast<int>(face);
        const int v0 = corner(f * 3), v1 = corner(f * 3 + 1), v2 = corner(f * 3 + 2);
        const int m0 = middle(f, 0), m1 = middle(f, 1), m2 = middle(f, 2);
        const std::array<int, 12> tris{v0, m0, m2, m0, v1, m1, m2, m1, v2, m0, m1, m2};
        out.indices.insert(out.indices.end(), tris.begin(), tris.end());
    }
    return out;
}

} // namespace anatomia
