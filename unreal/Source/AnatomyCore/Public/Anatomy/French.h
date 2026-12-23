#pragma once
// Noms francais (table), fiches et classement des resultats de recherche. Sans Unreal.
#include <map>
#include <sstream>
#include <string>
#include <vector>
#include "Anatomy/Classify.h"

namespace anatomia {

// Table "nom anglais <TAB> nom francais".
// Dans la cle, '*' remplace right/left et '#' un rang (first..twelfth).
// Dans la valeur : {m} {f} accordent le cote, {#m} {#f} accordent le rang.
class Lexicon {
public:
    void Load(const std::string& tsv) {
        std::istringstream in(tsv);
        std::string line;
        while (std::getline(in, line)) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            const size_t tab = line.find('\t');
            if (line.empty() || line[0] == ';' || tab == std::string::npos) continue;
            table_[line.substr(0, tab)] = line.substr(tab + 1);
        }
    }
    size_t Size() const { return table_.size(); }

    // Cle generique d'un nom : "right first rib" donne "* # rib".
    static std::string Key(const std::string& english) {
        int side = -1, rank = -1;
        return Split(english, side, rank);
    }

    // Chaine vide si le nom n'est pas dans la table : jamais de traduction devinee.
    std::string Translate(const std::string& english) const {
        const auto exact = table_.find(english);
        if (exact != table_.end()) return Fill(exact->second, -1, -1);
        int side = -1, rank = -1;
        const std::string key = Split(english, side, rank);
        const auto found = table_.find(key);
        return found == table_.end() ? std::string() : Fill(found->second, side, rank);
    }

private:
    static std::string Split(const std::string& english, int& side, int& rank) {
        static const char* const kRanks[] = {"first", "second", "third", "fourth", "fifth", "sixth",
            "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth"};
        std::istringstream in(english);
        std::string word, key;
        int sides = 0, ranks = 0;
        while (in >> word) {
            if (word == "right" || word == "left") {
                side = word == "right" ? 0 : 1;
                word = "*";
                ++sides;
            } else {
                for (int i = 0; i < 12; ++i)
                    if (word == kRanks[i]) { rank = i; word = "#"; ++ranks; break; }
            }
            key += (key.empty() ? "" : " ") + word;
        }
        // Deux cotes ou deux rangs : seul un nom exact de la table convient.
        return sides > 1 || ranks > 1 ? english : key;
    }

    static std::string Fill(std::string value, int side, int rank) {
        static const char* const kMasculine[] = {"premier", "deuxième", "troisième", "quatrième", "cinquième",
            "sixième", "septième", "huitième", "neuvième", "dixième", "onzième", "douzième"};
        static const char* const kFeminine[] = {"première", "deuxième", "troisième", "quatrième", "cinquième",
            "sixième", "septième", "huitième", "neuvième", "dixième", "onzième", "douzième"};
        if (side >= 0) {
            Replace(value, "{m}", side == 0 ? "droit" : "gauche");
            Replace(value, "{f}", side == 0 ? "droite" : "gauche");
            Replace(value, "{mp}", side == 0 ? "droits" : "gauches");
            Replace(value, "{fp}", side == 0 ? "droites" : "gauches");
        }
        if (rank >= 0) {
            Replace(value, "{#m}", kMasculine[rank]);
            Replace(value, "{#f}", kFeminine[rank]);
        }
        return value.find('{') == std::string::npos ? value : std::string();
    }

    static void Replace(std::string& text, const std::string& from, const std::string& to) {
        for (size_t at = text.find(from); at != std::string::npos; at = text.find(from, at + to.size()))
            text.replace(at, from.size(), to);
    }

    std::map<std::string, std::string> table_;
};

// Fiches : une ligne "@cle" puis le texte jusqu'a la fiche suivante.
inline std::map<std::string, std::string> ParseCards(const std::string& data) {
    std::map<std::string, std::string> cards;
    std::istringstream in(data);
    std::string line, key;
    while (std::getline(in, line)) {
        if (!line.empty() && line.back() == '\r') line.pop_back();
        if (!line.empty() && line[0] == ';') continue;
        if (!line.empty() && line[0] == '@') { key = line.substr(1); continue; }
        if (!key.empty()) cards[key] += line + "\n";
    }
    for (auto& kv : cards)
        while (!kv.second.empty() && kv.second.back() == '\n') kv.second.pop_back();
    return cards;
}

// 0 : ne correspond pas. Plus le score est haut, plus le resultat doit remonter.
inline int SearchScore(const std::string& english, const std::string& french, const std::string& query) {
    const std::string q = Fold(query);
    if (q.empty()) return 1;
    const std::string names[] = {Fold(french), Fold(english)};
    int best = 0;
    for (const std::string& n : names) {
        int score = 0;
        if (n == q) score = 5;
        else if (n.compare(0, q.size(), q) == 0) score = 4;
        else if ((" " + n).find(" " + q) != std::string::npos) score = 3;
        else if (n.find(q) != std::string::npos) score = 2;
        if (score > best) best = score;
    }
    return best == 0 && MatchesQuery(english, query) ? 1 : best;
}

} // namespace anatomia
