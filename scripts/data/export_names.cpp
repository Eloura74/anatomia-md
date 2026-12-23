// Ecrit meta.json : pieces (nom, traduction, couche) et ensembles composes.
// Reutilise le lexique et le classement de l'application (AnatomyCore).
#include <fstream>
#include <iostream>
#include <sstream>
#include <set>
#include "Anatomy/French.h"

using namespace anatomia;

static std::string Json(const std::string& s) {
    std::string out = "\"";
    for (char c : s) { if (c == '"' || c == '\\') out += '\\'; if (static_cast<unsigned char>(c) >= 0x20) out += c; }
    return out + "\"";
}
static std::vector<std::string> Tabs(std::string line) {
    if (!line.empty() && line.back() == '\r') line.pop_back();
    std::vector<std::string> cells; std::istringstream in(line); std::string cell;
    while (std::getline(in, cell, '\t')) cells.push_back(cell);
    return cells;
}
// Retire la mention ", nsn" du jeu de donnees, qui n'est pas un nom anatomique.
static std::string Clean(std::string s) {
    const size_t at = s.find(", nsn");
    if (at != std::string::npos) s.erase(at, 5);
    return s;
}
// Complements au classement automatique pour les intitules de la version 3.0.
static Category Refine3(const std::string& name, const std::set<std::string>& owners, Category c) {
    if (HasWord(name, "arteries|artery")) return Category::Artery;
    if (HasWord(name, "veins|vein") || name == "coronary sinus") return Category::Vein;
    if (name == "atlas" || name == "axis") return Category::Bone;
    if (name == "linea alba") return Category::Ligament;
    if (name == "ear" || HasWord(name, "hairs")) return Category::Skin;
    if (name.find("cartilage") != std::string::npos) return Category::Cartilage;
    if (owners.count("muscular system") && !HasWord(name, "nerve|ligament|tendon")) return Category::Muscle;
    if (HasWord(name, "duct|ureter|urethra|bladder|testis|epididymis|vesicle|prostate|penis|gland|thymus|"
        "trachea|bronchus|rectum|appendix|eyeball|sphincter") && !HasWord(name, "muscle")) return Category::Digestive;
    if (c != Category::Other) return c;
    if (owners.count("skeletal system")) return Category::Bone;
    if (owners.count("nervous system")) return Category::Nerve;
    return Category::Other;
}
static std::string Read(const std::string& path) {
    std::ifstream in(path, std::ios::binary); std::ostringstream all; all << in.rdbuf(); return all.str();
}

int main(int argc, char** argv) {
    if (argc != 4) { std::cerr << "usage : export_names <dossier donnees> <noms_fr.tsv> <pieces.txt>\n"; return 1; }
    const std::string data = argv[1];
    Lexicon lexicon; lexicon.Load(Read(argv[2]));
    std::map<std::string, std::string> names;
    std::string line;
    std::ifstream list(data + "/parts_list_e.txt");
    while (std::getline(list, line)) { auto c = Tabs(line); if (c.size() == 2) names[c[0]] = Clean(c[1]); }

    std::vector<std::string> parts; std::set<std::string> loaded;
    std::ifstream wanted(argv[3]);
    while (std::getline(wanted, line)) if (!line.empty()) { parts.push_back(line); loaded.insert(line); }

    std::map<std::string, std::pair<std::string, std::set<std::string>>> groups;
    std::ifstream composite(data + "/composite_parts.txt");
    std::getline(composite, line);
    while (std::getline(composite, line)) {
        auto c = Tabs(line);
        if (c.size() == 4 && loaded.count(c[2])) { groups[c[0]].first = Clean(c[1]); groups[c[0]].second.insert(c[2]); }
    }

    std::cout << "{\"parts\":[";
    for (size_t i = 0; i < parts.size(); ++i) {
        const std::string name = names.count(parts[i]) ? names[parts[i]] : parts[i];
        std::vector<std::pair<size_t, std::string>> in;
        for (const auto& g : groups) if (g.second.second.count(parts[i])) in.push_back({g.second.second.size(), g.second.first});
        std::sort(in.begin(), in.end());
        std::vector<std::string> chain{name};
        std::set<std::string> owners;
        for (const auto& g : in) { chain.push_back(g.second); owners.insert(g.second); }
        const Category category = Refine3(name, owners, Classify({}, chain));
        std::cout << (i ? "," : "") << "\n{\"id\":" << Json(parts[i]) << ",\"en\":" << Json(name)
                  << ",\"fr\":" << Json(lexicon.Translate(name)) << ",\"cat\":" << static_cast<int>(category)
                  << ",\"layer\":" << static_cast<int>(LayerOf(category)) << "}";
    }
    std::cout << "],\n\"groups\":[";
    std::map<std::string, size_t> index;
    for (size_t i = 0; i < parts.size(); ++i) index[parts[i]] = i;
    bool first = true;
    for (const auto& g : groups) {
        std::cout << (first ? "" : ",") << "\n{\"id\":" << Json(g.first) << ",\"en\":" << Json(g.second.first)
                  << ",\"fr\":" << Json(lexicon.Translate(g.second.first)) << ",\"els\":[";
        bool comma = false;
        for (const auto& e : g.second.second) { std::cout << (comma ? "," : "") << index[e]; comma = true; }
        std::cout << "]}";
        first = false;
    }
    std::cout << "]}\n";
}
