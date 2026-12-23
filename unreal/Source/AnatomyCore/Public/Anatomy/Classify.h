#pragma once
// Classement par tissu, alias de recherche francais et plan de coupe. Sans Unreal.
#include <cstring>
#include "Anatomy/BodyParts.h"

namespace anatomia {

enum class Category { Skin, Muscle, Bone, Cartilage, Ligament, Artery, Vein, Nerve, Brain,
                      Heart, Liver, Lung, Kidney, Spleen, Digestive, Other };
enum class Layer { Skin, Muscle, Skeleton, Artery, Vein, Nervous, Organ, Other, Count };

inline Layer LayerOf(Category c) {
    switch (c) {
    case Category::Skin: return Layer::Skin;
    case Category::Muscle: return Layer::Muscle;
    case Category::Bone: case Category::Cartilage: case Category::Ligament: return Layer::Skeleton;
    case Category::Artery: return Layer::Artery;
    case Category::Vein: return Layer::Vein;
    case Category::Nerve: case Category::Brain: return Layer::Nervous;
    case Category::Other: return Layer::Other;
    default: return Layer::Organ;
    }
}

// Vrai si l'un des mots (liste separee par des '|') figure en entier dans le nom.
inline bool HasWord(const std::string& name, const char* words) {
    const std::string s = " " + Fold(name) + " ";
    std::istringstream in(words);
    std::string w;
    while (std::getline(in, w, '|'))
        if (s.find(" " + w + " ") != std::string::npos) return true;
    return false;
}

inline bool ByKeyword(const std::string& n, Category& out) {
    if (HasWord(n, "artery|aorta|arterial")) out = Category::Artery;
    else if (HasWord(n, "vein|vena|venous")) out = Category::Vein;
    else if (HasWord(n, "nerve|ganglion")) out = Category::Nerve;
    else if (HasWord(n, "cartilage")) out = Category::Cartilage;
    else if (HasWord(n, "ligament|tendon|aponeurosis")) out = Category::Ligament;
    else if (HasWord(n, "muscle|pectoralis|deltoid|biceps|triceps|brachialis|abdominis|oblique|gluteus|"
        "trapezius|latissimus|flexor|extensor|adductor|abductor|levator|rotator|pronator|supinator|"
        "sartorius|gracilis|soleus|gastrocnemius|vastus|rectus|psoas|iliacus|intercostal|diaphragm|"
        "sternocleidomastoid|masseter|temporalis|pterygoid|scalene|serratus|rhomboid|teres|"
        "supraspinatus|infraspinatus|subscapularis|piriformis|obturator|fibularis|peroneus|tibialis|"
        "popliteus|plantaris|lumbrical|interosseous|semitendinosus|semimembranosus|tensor|pectineus|"
        "quadratus|anconeus|coracobrachialis|palmaris|opponens|multifidus|longissimus|iliocostalis|"
        "spinalis|semispinalis|splenius")) out = Category::Muscle;
    else if (HasWord(n, "bone|vertebra|rib|femur|tibia|fibula|humerus|radius|ulna|scapula|clavicle|sternum|"
        "mandible|maxilla|phalanx|patella|talus|calcaneus|sacrum|coccyx|ethmoid|sphenoid|vomer|tooth|"
        "metatarsal|metacarpal|scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate|"
        "cuboid")) out = Category::Bone;
    else if (HasWord(n, "skin")) out = Category::Skin;
    else if (HasWord(n, "brain|gyrus|cerebellum|thalamus|hypothalamus|pons|medulla oblongata|spinal cord"))
        out = Category::Brain;
    else return false;
    return true;
}

// Listes de noms de concepts contenant le maillage, du plus precis au plus large.
// isA : arbre IS-A de BodyParts3D ; partOf : arbre PART-OF.
inline Category Classify(const std::vector<std::string>& isA, const std::vector<std::string>& partOf) {
    Category c = Category::Other;
    if (!partOf.empty() && HasWord(partOf.front(), "artery|aorta|vein|vena")) {
        ByKeyword(partOf.front(), c);
        return c;
    }
    for (const auto& raw : isA) {
        const std::string n = Fold(raw);
        if (n == "muscle organ") return Category::Muscle;
        if (n == "bone organ") return Category::Bone;
        if (n == "cartilage organ") return Category::Cartilage;
        if (n == "ligament organ" || n == "ligament" || n == "tendon") return Category::Ligament;
        if (n == "artery") return Category::Artery;
        if (n == "vein") return Category::Vein;
        if (n == "nerve") return Category::Nerve;
        if (n == "skin") return Category::Skin;
    }
    if (!partOf.empty() && ByKeyword(partOf.front(), c)) return c;
    for (const auto& raw : partOf) {
        const std::string n = Fold(raw);
        if (n == "heart") return Category::Heart;
        if (n == "liver") return Category::Liver;
        if (n == "lung" || n == "left lung" || n == "right lung") return Category::Lung;
        if (n == "kidney" || n == "left kidney" || n == "right kidney") return Category::Kidney;
        if (n == "spleen") return Category::Spleen;
        if (n == "brain") return Category::Brain;
        if (n == "alimentary system" || n == "gastrointestinal tract") return Category::Digestive;
    }
    for (const auto& n : partOf)
        if (ByKeyword(n, c)) return c;
    return Category::Other;
}

// Alias de recherche courants (pas une nomenclature) ; l'affichage reste en anglais.
inline bool MatchesQuery(const std::string& englishName, const std::string& query) {
    const std::string name = Fold(englishName), q = Fold(query);
    if (q.empty() || name.find(q) != std::string::npos) return true;
    if (q.size() < 3) return false;
    static const char* const kAlias[][2] = {
        {"coeur", "heart"}, {"foie", "liver"}, {"poumon", "lung"}, {"rein", "kidney"}, {"cerveau", "brain"},
        {"estomac", "stomach"}, {"rate", "spleen"}, {"vessie", "urinary bladder"}, {"intestin", "intestine"},
        {"crane", "skull"}, {"colonne vertebrale", "vertebral column"}, {"moelle epiniere", "spinal cord"},
        {"trachee", "trachea"}, {"bronche", "bronch"}, {"oesophage", "esophagus"}, {"oeil", "eye"},
        {"aorte", "aorta"}, {"artere", "artery"}, {"veine", "vein"}, {"nerf", "nerve"},
        {"diaphragme", "diaphragm"}, {"bassin", "pelvis"}, {"main", "hand"}, {"pied", "foot"},
        {"ventricule", "ventricle"}, {"oreillette", "atrium"}, {"cotes", "rib"}, {"thyroide", "thyroid"}};
    for (const auto& a : kAlias)
        if (std::string(a[0]).compare(0, q.size(), q) == 0 && name.find(a[1]) != std::string::npos) return true;
    return false;
}

// Reduit le segment [a,b] a la partie conservee : dot(p, n) <= offset. Faux si tout est coupe.
inline bool ClipSegment(Vec3& a, Vec3& b, const Vec3& n, double offset) {
    const double da = a.x * n.x + a.y * n.y + a.z * n.z - offset;
    const double db = b.x * n.x + b.y * n.y + b.z * n.z - offset;
    if (da > 0 && db > 0) return false;
    if (da > 0 || db > 0) {
        const double t = da / (da - db);
        const Vec3 p{a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t};
        if (da > 0) a = p; else b = p;
    }
    return true;
}

} // namespace anatomia
