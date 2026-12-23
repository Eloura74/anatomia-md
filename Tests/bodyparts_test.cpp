#include "Anatomy/BodyParts.h"
#include <cassert>
#include <iostream>
using namespace anatomia;
int main() {  // donnees fictives de test
    const Mesh m = ParseObj("# c\nv 0 0 0\nv 10 0 0\nv 0 10 0\nvn 0 0 1\nf 1//1 2//1 3//1\nf 1 2 99\n");
    assert(m.positions.size() == 3 && m.indices.size() == 3);
    assert(m.positions[1].x == 1.0 && m.positions[2].y == -1.0);
    assert(m.normals[0].z > 0.99);  // la face reste orientee vers l'exterieur
    const auto c = ParseElementParts(
        "concept id\tname\telement file id\r\nFMA2\theart\tFJ1\r\nFMA2\theart\tFJ2\r\nFMA1\tvalve\tFJ1\r\n");
    assert(c.size() == 2 && c[0].name == "valve" && c[1].elements.size() == 2);
    assert(Broader(c, {"FJ1"}) == 1 && Broader(c, {"FJ1", "FJ2"}) == -1);
    assert(GuessTissue("Left coronary artery") == Tissue::Artery);
    assert(GuessTissue("fibrous ring") == Tissue::Other);
    assert(GuessTissue("seventh rib") == Tissue::Bone);
    Atlas a;
    for (const char* id : {"a", "b", "c"}) a.Add({id, "", id, id, "t"});
    a.IsolateMany({"a", "b"});
    assert(a.IsVisible("a") && a.IsVisible("b") && !a.IsVisible("c"));
    a.HideMany({"a", "b"});
    assert(!a.IsVisible("a") && a.Undo() && a.IsVisible("b"));
    std::cout << "bodyparts: OK\n";
}
