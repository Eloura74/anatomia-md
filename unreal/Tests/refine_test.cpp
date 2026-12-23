#include "Anatomy/French.h"
#include "Anatomy/Labels.h"
#include "Anatomy/Refine.h"
#include "Anatomy/Tour.h"
#include <cassert>
#include <fstream>
#include <iostream>
#include <tuple>
using namespace anatomia;

static std::string Read(const char* path) {
    std::ifstream in(path, std::ios::binary);
    assert(in);
    std::ostringstream s;
    s << in.rdbuf();
    return s.str();
}

// Surface fermee : chaque arete, repérée par la position de ses extremites, borde deux triangles.
static bool Watertight(const Mesh& m) {
    using P = std::tuple<long long, long long, long long>;
    auto key = [&m](int i) {
        const Vec3 p = m.positions[i];
        return P{std::llround(p.x * 1e6), std::llround(p.y * 1e6), std::llround(p.z * 1e6)};
    };
    std::map<std::pair<P, P>, int> edges;
    for (size_t t = 0; t < m.indices.size(); t += 3)
        for (int k = 0; k < 3; ++k) {
            P a = key(m.indices[t + k]), b = key(m.indices[t + (k + 1) % 3]);
            if (b < a) std::swap(a, b);
            ++edges[{a, b}];
        }
    for (const auto& e : edges)
        if (e.second != 2) return false;
    return true;
}

static bool Has(const Mesh& m, double x, double y, double z) {
    for (const Vec3& p : m.positions)
        if (std::fabs(p.x - x) + std::fabs(p.y - y) + std::fabs(p.z - z) < 1e-9) return true;
    return false;
}

int main() {
    // Octaedre (10 unites = 1 cm) : les milieux se bombent, les sommets ne bougent pas.
    const Mesh octa = ParseObj("v 10 0 0\nv -10 0 0\nv 0 10 0\nv 0 -10 0\nv 0 0 10\nv 0 0 -10\n"
        "f 1 3 5\nf 3 2 5\nf 2 4 5\nf 4 1 5\nf 3 1 6\nf 2 3 6\nf 4 2 6\nf 1 4 6\n");
    const Mesh round = Refine(octa, 80.0);
    assert(round.indices.size() == octa.indices.size() * 4 && Watertight(octa) && Watertight(round));
    for (const Vec3& p : octa.positions) assert(Has(round, p.x, p.y, p.z));
    for (size_t i = 0; i < round.positions.size(); ++i) {
        const Vec3 p = round.positions[i];
        const double r = std::sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
        assert(r > 0.85 && r < 1.0 + 1e-9);
        const Vec3 n = round.normals[i];
        assert(n.x * p.x + n.y * p.y + n.z * p.z > 0);  // normales vers l'exterieur
    }
    // Sous le seuil vif, l'octaedre reste a facettes.
    const Mesh hard = Refine(octa, 30.0);
    assert(Watertight(hard) && Has(hard, 0.5, -0.5, 0.0) && hard.positions.size() > round.positions.size());
    // Cube : faces planes et aretes vives conservees exactement.
    const Mesh cube = ParseObj("v 0 0 0\nv 10 0 0\nv 10 10 0\nv 0 10 0\nv 0 0 10\nv 10 0 10\nv 10 10 10\nv 0 10 10\n"
        "f 1 3 2\nf 1 4 3\nf 5 6 7\nf 5 7 8\nf 1 2 6\nf 1 6 5\nf 2 3 7\nf 2 7 6\nf 3 4 8\nf 3 8 7\nf 4 1 5\nf 4 5 8\n");
    const Mesh fine = Refine(cube);
    assert(fine.indices.size() == 144 && Watertight(fine) && fine.positions.size() == fine.normals.size());
    for (size_t i = 0; i < fine.positions.size(); ++i) {
        const Vec3 p = fine.positions[i], n = fine.normals[i];
        const double c[] = {p.x, -p.y, p.z};
        bool onFace = false;
        for (double v : c) onFace = onFace || std::fabs(v) < 1e-9 || std::fabs(v - 1.0) < 1e-9;
        assert(onFace);
        assert(std::fabs(std::fabs(n.x) + std::fabs(n.y) + std::fabs(n.z) - 1.0) < 1e-9);  // normale d'axe
    }
    assert(Refine(Mesh{}).indices.empty());

    const auto y = StackLabels({50, 52, 51, 400}, 20, 0, 410);
    assert(y[0] == 50 && y[2] == 70 && y[1] == 90 && y[3] == 400);
    const auto low = StackLabels({100, 100}, 20, 0, 100);
    assert(low[0] == 80 && low[1] == 100);

    // Chaque structure citee par une visite doit exister dans la table des noms.
    Lexicon lexicon;
    lexicon.Load(Read("Content/Lexique/noms_fr.tsv"));
    const auto tours = ParseTours(Read("Content/Lexique/visites_fr.txt"));
    assert(tours.size() == 3);
    for (const auto& tour : tours) {
        assert(!tour.title.empty() && tour.source.find("Source : ") == 0 && tour.steps.size() >= 5);
        for (const auto& step : tour.steps) {
            assert(!step.text.empty());
            for (const auto& name : step.names)
                if (lexicon.Translate(name).empty()) { std::cerr << "inconnu : " << name << "\n"; return 1; }
        }
    }
    std::cout << "refine: OK (" << tours[0].steps.size() << "/" << tours[1].steps.size() << "/"
              << tours[2].steps.size() << " etapes)\n";
}
