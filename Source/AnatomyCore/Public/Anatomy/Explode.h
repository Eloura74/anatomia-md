#pragma once
// Disposition des pieces en vue eclatee. Schematique : les positions ne sont plus anatomiques.
#include <algorithm>
#include <cmath>
#include <set>
#include <vector>
#include "Anatomy/BodyParts.h"

namespace anatomia {

struct Box3 { Vec3 center, half; };

// Deplacements qui ecartent les boites jusqu'a supprimer leurs recouvrements.
inline std::vector<Vec3> SeparationOffsets(const std::vector<Box3>& boxes, int iterations = 80, double margin = 0.4) {
    const size_t n = boxes.size();
    std::vector<Vec3> offsets(n, {0, 0, 0});
    if (n < 2) return offsets;
    Vec3 g{0, 0, 0};
    for (const auto& b : boxes) { g.x += b.center.x / n; g.y += b.center.y / n; g.z += b.center.z / n; }
    std::vector<Vec3> p(n);
    for (size_t i = 0; i < n; ++i) {
        const Vec3 c = boxes[i].center;
        // Petit decalage en spirale pour departager les centres confondus.
        const double a = 2.399963 * static_cast<double>(i);
        p[i] = {c.x + (c.x - g.x) * 0.8 + std::cos(a) * 0.05, c.y + (c.y - g.y) * 0.8,
                c.z + (c.z - g.z) * 0.8 + std::sin(a) * 0.05};
    }
    for (int it = 0; it < iterations; ++it) {
        bool moved = false;
        for (size_t i = 0; i < n; ++i)
            for (size_t j = i + 1; j < n; ++j) {
                const Vec3 hi = boxes[i].half, hj = boxes[j].half;
                const double dx = p[j].x - p[i].x, dy = p[j].y - p[i].y, dz = p[j].z - p[i].z;
                const double ox = hi.x + hj.x + margin - std::fabs(dx);
                const double oy = hi.y + hj.y + margin - std::fabs(dy);
                const double oz = hi.z + hj.z + margin - std::fabs(dz);
                if (ox <= 1e-6 || oy <= 1e-6 || oz <= 1e-6) continue;
                moved = true;
                // La profondeur (y) est penalisee : on separe d'abord face a l'observateur.
                if (ox <= oz && ox <= oy * 2) {
                    const double s = (dx < 0 ? -ox : ox) * 0.5;
                    p[i].x -= s; p[j].x += s;
                } else if (oz <= oy * 2) {
                    const double s = (dz < 0 ? -oz : oz) * 0.5;
                    p[i].z -= s; p[j].z += s;
                } else {
                    const double s = (dy < 0 ? -oy : oy) * 0.5;
                    p[i].y -= s; p[j].y += s;
                }
            }
        if (!moved) break;
    }
    for (size_t i = 0; i < n; ++i)
        offsets[i] = {p[i].x - boxes[i].center.x, p[i].y - boxes[i].center.y, p[i].z - boxes[i].center.z};
    return offsets;
}

// Corps entier : une colonne par couche presente, cote a cote.
inline std::vector<double> ColumnOffsets(const std::vector<int>& layerOfPart, double spacing) {
    std::set<int> present(layerOfPart.begin(), layerOfPart.end());
    const std::vector<int> order(present.begin(), present.end());
    std::vector<double> out;
    for (int layer : layerOfPart) {
        const auto slot = std::find(order.begin(), order.end(), layer) - order.begin();
        out.push_back((static_cast<double>(slot) - (order.size() - 1) / 2.0) * spacing);
    }
    return out;
}

} // namespace anatomia
