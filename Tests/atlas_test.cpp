#include "Anatomy/Atlas.h"
#include <cassert>
#include <iostream>
int main() {
    anatomia::Atlas a;  // donnees de test, pas une reference medicale
    assert(a.Add({"heart", "", "Cœur", "Heart", "test"}));
    assert(a.Add({"lv", "heart", "Ventricule gauche", "Left ventricle", "test"}));
    assert(a.Add({"other", "", "Élément test", "Test item", "test"}));
    assert(!a.Add({"heart", "", "x", "x", "test"}));
    assert(!a.Add({"orphan", "missing", "x", "x", "test"}));
    assert(a.Search("element").size() == 1);
    assert(a.Search("VENTRICLE").size() == 1);
    a.Isolate("heart");
    assert(a.IsVisible("lv") && !a.IsVisible("other"));
    a.Hide("lv");
    assert(!a.IsVisible("lv"));
    assert(a.Undo() && a.IsVisible("lv"));
    assert(a.Redo() && !a.IsVisible("lv"));
    a.ShowAll();
    assert(a.IsVisible("other"));
    std::cout << "atlas: OK\n";
}
