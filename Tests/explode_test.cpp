#include "Anatomy/Explode.h"
#include <cassert>
#include <iostream>
using namespace anatomia;
int main() {
    std::vector<Box3> b(12, {{0, 0, 0}, {1, 1, 1}});
    const auto o = SeparationOffsets(b, 400);
    for (size_t i = 0; i < b.size(); ++i)
        for (size_t j = i + 1; j < b.size(); ++j)
            assert(std::fabs(o[i].x - o[j].x) > 1.9 || std::fabs(o[i].y - o[j].y) > 1.9 ||
                   std::fabs(o[i].z - o[j].z) > 1.9);
    assert(SeparationOffsets({b[0]})[0].x == 0);
    const auto c = ColumnOffsets({1, 3, 1, 6}, 10);
    assert(c[0] == -10 && c[1] == 0 && c[2] == -10 && c[3] == 10);
    const Mesh m = ParseObj("v 0 0 0\nv 10 0 0\nv 0 10 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nf 1 2 3\nf 4 5 6\n");
    assert(m.positions.size() == 4 && m.indices.size() == 6);  // sommets confondus soudes
    std::cout << "explode: OK\n";
}
