import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // La page reste entre l'encoche et la barre d'accueil ; derriere, la couleur de l'atlas.
            ZStack {
                Color(red: 10 / 255, green: 14 / 255, blue: 20 / 255).ignoresSafeArea()
                CapacitorView().ignoresSafeArea(.keyboard)
            }
            .preferredColorScheme(.dark)
            .onOpenURL { url in
                SceneDelegateProxy.shared.handle(openURL: url)
            }
        }
    }
}
