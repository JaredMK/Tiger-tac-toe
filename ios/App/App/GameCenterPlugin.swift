import UIKit
import GameKit
import Capacitor

// Game Center for the game's own pages (src/net/gamecenter.js): sign in, report achievements, open them.
// No player ID or name ever goes to the web page: it only hears whether someone is signed in.
@objc(GameCenterPlugin)
final class GameCenterPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GameCenterPlugin"
    let jsName = "GameCenter"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "report", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    @MainActor private var started = false

    // GameKit keeps this handler for the app's life and calls it again whenever the sign-in changes. The answer to the page
    // never waits on it: iOS 26 can leave it uncalled while its own sign-in sheet is up. report and open look for themselves.
    @objc func signIn(_ call: CAPPluginCall) {
        Task { @MainActor in
            if !started {
                started = true
                GKLocalPlayer.local.authenticateHandler = { [weak self] sheet, _ in
                    guard let sheet = sheet else { return }
                    DispatchQueue.main.async { self?.bridge?.viewController?.present(sheet, animated: true) }
                }
            }
            call.resolve(["signedIn": GKLocalPlayer.local.isAuthenticated])
        }
    }

    // progress: { achievement ID: whole percent }. Only what is further along than Game Center already has is sent, so an
    // earned one never shows its banner twice. A player with a long history earns many at once: three banners at most.
    @objc func report(_ call: CAPPluginCall) {
        let progress = call.getObject("progress") ?? [:]
        Task { @MainActor in
            guard GKLocalPlayer.local.isAuthenticated else { return call.resolve(["signedIn": false]) }
            do {
                var had = [String: Double]()
                for item in try await GKAchievement.loadAchievements() { had[item.identifier] = item.percentComplete }
                var banners = 0
                var items = [GKAchievement]()
                for (id, value) in progress {
                    guard let percent = (value as? NSNumber)?.doubleValue, percent > (had[id] ?? 0) else { continue }
                    let item = GKAchievement(identifier: id)
                    item.percentComplete = min(percent, 100)
                    if percent >= 100 { banners += 1 }
                    item.showsCompletionBanner = banners <= 3
                    items.append(item)
                }
                if !items.isEmpty { try await GKAchievement.report(items) }
                call.resolve(["signedIn": true])
            } catch { call.reject("Achievements not reported") }
        }
    }

    // GKAccessPoint opens the achievements without its button ever showing (GKGameCenterViewController is deprecated).
    // Its handler is not waited for: some iOS versions never call it.
    @objc func open(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard GKLocalPlayer.local.isAuthenticated else { return call.resolve(["signedIn": false]) }
            GKAccessPoint.shared.parentWindow = bridge?.viewController?.view.window
            GKAccessPoint.shared.trigger(state: .achievements) { }
            call.resolve(["signedIn": true])
        }
    }
}
