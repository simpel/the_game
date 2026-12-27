import Capacitor
import GameKit

/// Game Center for the page (src/platform/native.ts). GamesPlugin.java is the same for Play Games.
@objc(GamesPlugin)
public class GamesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GamesPlugin"
    public let jsName = "Games"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signedIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "report", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)
    ]

    /// Apple's sign-in, kept until the player asks for Game Center: it never comes up by itself.
    private var signInSheet: UIViewController?
    /// Waiting for Game Center's first answer, or for the player to be done with the sheet.
    private var waiting: [CAPPluginCall] = []
    private var answered = false

    override public func load() {
        DispatchQueue.main.async {
            GKLocalPlayer.local.authenticateHandler = { [weak self] sheet, _ in
                guard let self else { return }
                self.answered = true
                self.signInSheet = sheet
                let calls = self.waiting
                self.waiting = []
                calls.forEach { self.goOn($0) }
            }
        }
    }

    @objc func signedIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.answer(call) }
    }

    /// Signs in, showing Apple's sheet if it takes that. Once the player has said no, only the phone's settings help.
    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.answered { return self.goOn(call) }
            self.waiting.append(call)
            // no answer at all, as when offline: say no rather than keep the player waiting
            DispatchQueue.main.asyncAfter(deadline: .now() + 10) {
                if self.answered { return }
                let calls = self.waiting
                self.waiting = []
                calls.forEach { self.answer($0) }
            }
        }
    }

    private func goOn(_ call: CAPPluginCall) {
        guard !GKLocalPlayer.local.isAuthenticated, let sheet = signInSheet, let page = bridge?.viewController else {
            return answer(call)
        }
        signInSheet = nil
        waiting.append(call) // the handler comes again when the player is done
        page.present(sheet, animated: true)
    }

    private func answer(_ call: CAPPluginCall) {
        call.resolve(["signedIn": GKLocalPlayer.local.isAuthenticated])
    }

    /// Only once signed in. Achievements the player has already are left alone, so their banner shows once.
    @objc func report(_ call: CAPPluginCall) {
        guard let board = call.getString("board"), let score = call.getInt("score") else {
            return call.reject("board and score are needed")
        }
        let feats = call.getArray("feats", String.self) ?? []
        let player = GKLocalPlayer.local
        let sendFeats = {
            GKAchievement.loadAchievements { had, error in
                if let error { return call.reject(error.localizedDescription) }
                let done = Set((had ?? []).filter { $0.isCompleted }.map { $0.identifier })
                let new = feats.filter { !done.contains($0) }.map { id -> GKAchievement in
                    let feat = GKAchievement(identifier: id)
                    feat.percentComplete = 100
                    feat.showsCompletionBanner = true
                    return feat
                }
                if new.isEmpty { return call.resolve() }
                GKAchievement.report(new) { error in
                    if let error { call.reject(error.localizedDescription) } else { call.resolve() }
                }
            }
        }
        if score <= 0 { return sendFeats() }
        GKLeaderboard.submitScore(score, context: 0, player: player, leaderboardIDs: [board]) { error in
            if let error { call.reject(error.localizedDescription) } else { sendFeats() }
        }
    }

    /// Only once signed in. `board`: the leaderboards; without it, the achievements.
    @objc func open(_ call: CAPPluginCall) {
        let state: GKGameCenterViewControllerState = call.getString("board") == nil ? .achievements : .leaderboards
        DispatchQueue.main.async {
            GKAccessPoint.shared.trigger(state: state) {} // some iOS versions never call back: don't wait for it
            call.resolve()
        }
    }
}
