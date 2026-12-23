#pragma once
// Mouvements ILLUSTRATIFS : amplitudes et rythmes choisis, non physiologiques.
#include <cmath>

namespace anatomia {

constexpr double kTau = 6.283185307179586;

inline double Pulse(double t, double start, double end) {
    return t > start && t < end ? std::sin(kTau * 0.5 * (t - start) / (end - start)) : 0.0;
}

// Echelle d'une piece du coeur (70 cycles par minute), oreillettes avant les ventricules.
inline double HeartScale(double seconds, bool atrium) {
    const double period = 60.0 / 70.0;
    const double t = std::fmod(seconds, period) / period;
    return 1.0 - 0.07 * (atrium ? Pulse(t, 0.0, 0.2) : Pulse(t, 0.18, 0.55));
}

// 0 en fin d'expiration, 1 en fin d'inspiration (15 cycles par minute).
inline double Breath(double seconds) { return 0.5 - 0.5 * std::cos(kTau * seconds / 4.0); }

} // namespace anatomia
