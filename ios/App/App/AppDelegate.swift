import UIKit
import AVFoundation
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Suri is audio-first (rule 6 in CLAUDE.md): a four-year-old cannot read, so a story that is
        // silent is a story that does not work. iOS mutes Web Audio when the side switch is on
        // silent, and once the first tap has started the sound engine every line of a story plays
        // through Web Audio; that is the likeliest reason the owner heard no voice in the stories on
        // his iPhone (2026-12-04, the phone was on silent in his screenshots). The page asks
        // for "playback" through navigator.audioSession (src/util/audio.ts), which not every
        // WKWebView honours, so the app says it here as well, the way an audiobook app does. No
        // background audio mode is declared, so nothing plays on once the app is left.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [])
        try? AVAudioSession.sharedInstance().setActive(true)
        return true
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

}

/// The one window of the app, which UIKit makes from Main.storyboard (Info.plist,
/// UIApplicationSceneManifest).
///
/// An app built with the iOS 27 SDK that still keeps its window on the app delegate is stopped by
/// UIKit before its first frame: Apple rejected version 1.0 (114) on 2026-12-23 because it crashed
/// on launch on an iPad, and that was the first build made with Xcode 27 (TN3187, "Migrating to the
/// UIKit scene-based life cycle"). Capacitor supports this itself from 8.5; this project is on 7,
/// so a link that opens the app is handed on here, to the same proxy the app delegate used.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        handOver(connectionOptions.urlContexts)
        for activity in connectionOptions.userActivities { self.scene(scene, continue: activity) }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        handOver(URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
    }

    private func handOver(_ contexts: Set<UIOpenURLContext>) {
        for context in contexts {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: [:])
        }
    }

}
