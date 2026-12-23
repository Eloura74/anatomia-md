#include "Anatomy/Session.h"
#include "Anatomy/Atlas.h"
#include <cassert>
#include <iostream>
using namespace anatomia;
int main() {
    const auto m = ParseMarkers(SerializeMarkers({{1.5, -2, 3, "note\tsur\ndeux lignes"}}) + "invalide\n");
    assert(m.size() == 1 && m[0].x == 1.5 && m[0].y == -2 && m[0].text == "note sur deux lignes");
    ViewState v, r;
    v.yaw = 12.5; v.layers[1] = 1; v.clipAxis = 2; v.hidden = {"FJ1", "FJ2"};
    assert(ParseView(SerializeView(v), r) && r.yaw == 12.5 && r.layers[1] == 1 && r.hidden == v.hidden);
    assert(!ParseView("n'importe quoi", r) && r.yaw == 12.5);
    v.clipAxis = 9;
    assert(!ParseView(SerializeView(v), r));
    Atlas a;
    a.Add({"FJ1", "", "a", "a", "t"});
    a.SetHidden({"FJ1", "inconnu"});
    assert(a.Hidden().size() == 1 && !a.IsVisible("FJ1") && a.Undo() && a.IsVisible("FJ1"));
    std::cout << "session: OK\n";
}
