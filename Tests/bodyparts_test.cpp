#include "Anatomy/Classify.h"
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
    using C = Category;
    assert(Classify({}, {"left coronary artery", "heart"}) == C::Artery);
    assert(Classify({}, {"wall of left ventricle", "heart"}) == C::Heart);
    assert(Classify({}, {"lobe of liver", "liver", "alimentary system"}) == C::Liver);
    assert(Classify({}, {"right pectoralis major"}) == C::Muscle);
    assert(Classify({}, {"right rectus femoris"}) == C::Muscle);
    assert(Classify({"muscle organ"}, {"unnamed"}) == C::Muscle);
    assert(Classify({}, {"seventh rib"}) == C::Bone);
    assert(Classify({}, {"fibrous ring"}) == C::Other);
    assert(LayerOf(C::Heart) == Layer::Organ && LayerOf(C::Cartilage) == Layer::Skeleton);
    assert(MatchesQuery("heart", "c\xc5\x93ur") && MatchesQuery("heart", "coeur"));
    assert(MatchesQuery("left lobe of liver", "foie") && !MatchesQuery("heart", "foie"));
    assert(MatchesQuery("Liver", "liv") && !MatchesQuery("heart", "xy"));
    Vec3 p{0, 0, -10}, q{0, 0, 10};
    assert(ClipSegment(p, q, {0, 0, 1}, 2) && p.z == -10 && q.z == 2);
    Vec3 r{0, 0, 5}, t{0, 0, 9};
    assert(!ClipSegment(r, t, {0, 0, 1}, 2));
    Atlas a;
    for (const char* id : {"a", "b", "c"}) a.Add({id, "", id, id, "t"});
    a.IsolateMany({"a", "b"});
    assert(a.IsVisible("a") && a.IsVisible("b") && !a.IsVisible("c"));
    a.HideMany({"a", "b"});
    assert(!a.IsVisible("a") && a.Undo() && a.IsVisible("b"));
    std::cout << "bodyparts: OK\n";
}
