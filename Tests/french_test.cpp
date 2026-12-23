#include "Anatomy/French.h"
#include "Anatomy/Motion.h"
#include <cassert>
#include <fstream>
#include <iostream>
using namespace anatomia;
static std::string Read(const char* path) {
    std::ifstream in(path, std::ios::binary);
    assert(in);
    std::ostringstream s;
    s << in.rdbuf();
    return s.str();
}
int main() {
    Lexicon l;
    const std::string table = Read("Content/Lexique/noms_fr.tsv");
    l.Load(table);
    assert(l.Translate("heart") == "cœur");
    assert(l.Translate("right lung") == "poumon droit");
    assert(l.Translate("upper lobe of left lung") == "lobe supérieur du poumon gauche");
    assert(l.Translate("right first rib") == "première côte droite");
    assert(l.Translate("left first metacarpal bone") == "premier métacarpien gauche");
    assert(l.Translate("intervertebral disk of third thoracic vertebra")
           == "disque intervertébral de la troisième vertèbre thoracique");
    assert(l.Translate("dorsal carpal branch of left radial artery") == "rameau carpien dorsal de l'artère radiale gauche");
    assert(l.Translate("unknown structure").empty());
    assert(l.Translate("right branch of left thing").empty());
    // Chaque modele doit pouvoir etre rempli : aucun accord oublie.
    std::istringstream in(table);
    std::string line;
    while (std::getline(in, line)) {
        if (line.empty() || line[0] == ';') continue;
        std::string key = line.substr(0, line.find('\t'));
        const size_t s = key.find('*');
        if (s != std::string::npos) key.replace(s, 1, "right");
        const size_t r = key.find("# ");
        if (r != std::string::npos) key.replace(r, 1, "second");
        if (l.Translate(key).empty()) { std::cerr << "modele invalide : " << line << "\n"; return 1; }
    }
    const auto cards = ParseCards(Read("Content/Lexique/fiches_fr.txt"));
    assert(cards.size() == 18);
    for (const auto& kv : cards) assert(kv.second.find("Source : ") != std::string::npos && !l.Translate(
        kv.first[0] == '*' ? "right" + kv.first.substr(1) : kv.first).empty());
    assert(cards.count(Lexicon::Key("left kidney")));
    assert(SearchScore("heart", "cœur", "coeur") == 5);
    assert(SearchScore("wall of heart", "paroi du cœur", "coeur") == 3);
    assert(SearchScore("heart", "cœur", "zzz") == 0);
    for (double t = 0; t < 8; t += 0.01) {
        assert(HeartScale(t, true) <= 1.0 && HeartScale(t, false) >= 0.93 - 1e-9);
        assert(Breath(t) >= 0.0 && Breath(t) <= 1.0);
    }
    std::cout << "french: OK (" << l.Size() << " modeles)\n";
}
