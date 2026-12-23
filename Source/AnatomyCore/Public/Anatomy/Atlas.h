#pragma once
// Noyau sans dependance Unreal : hierarchie, recherche, visibilite, annulation.
#include <cctype>
#include <map>
#include <set>
#include <algorithm>
#include <string>
#include <vector>

namespace anatomia {

struct Structure { std::string id, parentId, nameFr, nameEn, assetId; };

// Minuscules et sans accents francais (UTF-8), pour la recherche.
inline std::string Fold(const std::string& s) {
    std::string out;
    for (size_t i = 0; i < s.size(); ++i) {
        unsigned char c = s[i];
        if (c == 0xC3 && i + 1 < s.size()) {
            unsigned char d = static_cast<unsigned char>(s[++i]) | 0x20;
            if (d >= 0xA0 && d <= 0xA5) out += 'a';
            else if (d == 0xA7) out += 'c';
            else if (d >= 0xA8 && d <= 0xAB) out += 'e';
            else if (d >= 0xAC && d <= 0xAF) out += 'i';
            else if (d >= 0xB2 && d <= 0xB6) out += 'o';
            else if (d >= 0xB9 && d <= 0xBC) out += 'u';
        } else if (c == 0xC5 && i + 1 < s.size() && (static_cast<unsigned char>(s[i + 1]) | 1) == 0x93) {
            out += "oe";
            ++i;
        } else out += static_cast<char>(std::tolower(c));
    }
    return out;
}

class Atlas {
public:
    // Le parent doit exister : les cycles sont donc impossibles.
    bool Add(const Structure& s) {
        if (s.id.empty() || items_.count(s.id)) return false;
        if (!s.parentId.empty() && !items_.count(s.parentId)) return false;
        items_[s.id] = s;
        return true;
    }
    std::vector<std::string> Subtree(const std::string& root) const {
        std::vector<std::string> ids;
        if (!items_.count(root)) return ids;
        ids.push_back(root);
        for (size_t i = 0; i < ids.size(); ++i)
            for (const auto& kv : items_)
                if (kv.second.parentId == ids[i]) ids.push_back(kv.first);
        return ids;
    }
    std::vector<std::string> Search(const std::string& query) const {
        std::vector<std::string> hits;
        const std::string q = Fold(query);
        if (q.empty()) return hits;
        for (const auto& kv : items_)
            if (Fold(kv.second.nameFr).find(q) != std::string::npos ||
                Fold(kv.second.nameEn).find(q) != std::string::npos) hits.push_back(kv.first);
        return hits;
    }
    bool IsVisible(const std::string& id) const { return items_.count(id) && !hidden_.count(id); }
    void Hide(const std::string& id) {
        auto next = hidden_;
        for (const auto& x : Subtree(id)) next.insert(x);
        Apply(next);
    }
    void Isolate(const std::string& id) {
        const auto keep = Subtree(id);
        if (keep.empty()) return;
        std::set<std::string> next;
        for (const auto& kv : items_) next.insert(kv.first);
        for (const auto& x : keep) next.erase(x);
        Apply(next);
    }
    // Plusieurs structures en une seule etape d'annulation.
    void HideMany(const std::vector<std::string>& ids) {
        auto next = hidden_;
        for (const auto& id : ids)
            for (const auto& x : Subtree(id)) next.insert(x);
        Apply(next);
    }
    void IsolateMany(const std::vector<std::string>& ids) {
        std::set<std::string> next;
        for (const auto& kv : items_) next.insert(kv.first);
        bool found = false;
        for (const auto& id : ids)
            for (const auto& x : Subtree(id)) { next.erase(x); found = true; }
        if (found) Apply(next);
    }
    const std::set<std::string>& Hidden() const { return hidden_; }
    // Restaure un ensemble masque (vue enregistree), annulable en une etape.
    void SetHidden(const std::set<std::string>& ids) {
        std::set<std::string> next;
        for (const auto& id : ids)
            if (items_.count(id)) next.insert(id);
        Apply(next);
    }
    void ShowAll() { Apply({}); }
    bool Undo() { return Step(undo_, redo_); }
    bool Redo() { return Step(redo_, undo_); }

private:
    using Set = std::set<std::string>;
    void Apply(const Set& next) {
        if (next == hidden_) return;
        undo_.push_back(hidden_);
        redo_.clear();
        hidden_ = next;
    }
    bool Step(std::vector<Set>& from, std::vector<Set>& to) {
        if (from.empty()) return false;
        to.push_back(hidden_);
        hidden_ = from.back();
        from.pop_back();
        return true;
    }
    std::map<std::string, Structure> items_;
    Set hidden_;
    std::vector<Set> undo_, redo_;
};

} // namespace anatomia
