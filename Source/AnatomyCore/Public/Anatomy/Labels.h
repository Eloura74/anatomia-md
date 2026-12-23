#pragma once
// Empilement d'etiquettes d'une colonne sans chevauchement. Sans Unreal.
#include <algorithm>
#include <numeric>
#include <vector>

namespace anatomia {

// wanted : ordonnees souhaitees. Renvoie, dans le meme ordre, des ordonnees espacees d'au moins
// height et comprises entre top et bottom tant que la colonne peut les contenir.
inline std::vector<double> StackLabels(const std::vector<double>& wanted, double height, double top, double bottom) {
    std::vector<size_t> order(wanted.size());
    std::iota(order.begin(), order.end(), size_t{0});
    std::stable_sort(order.begin(), order.end(), [&wanted](size_t a, size_t b) { return wanted[a] < wanted[b]; });
    std::vector<double> y(wanted.size());
    double next = top;
    for (size_t i : order) {
        y[i] = std::max(wanted[i], next);
        next = y[i] + height;
    }
    double limit = bottom;
    for (auto it = order.rbegin(); it != order.rend(); ++it) {
        y[*it] = std::min(y[*it], limit);
        limit = y[*it] - height;
    }
    return y;
}

} // namespace anatomia
