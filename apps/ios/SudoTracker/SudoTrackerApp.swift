import SwiftUI
import UIKit

@main
struct SudoTrackerApp: App {
  @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

  var body: some Scene {
    WindowGroup {
      TrackerRootView()
        .onOpenURL { url in
          NotificationCenter.default.post(name: .trackerOpenURL, object: url)
        }
    }
  }
}

final class AppDelegate: NSObject, UIApplicationDelegate {
  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    if let item = launchOptions?[.shortcutItem] as? UIApplicationShortcutItem {
      openShortcut(item)
    }
    return true
  }

  func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    openShortcut(shortcutItem)
    completionHandler(true)
  }

  private func openShortcut(_ item: UIApplicationShortcutItem) {
    let path: String
    switch item.type {
    case AppConfig.shortcutInbox: path = "/#inbox"
    case AppConfig.shortcutMyTasks: path = "/#mytasks"
    default: path = (item.userInfo?["path"] as? String) ?? "/"
    }
    NotificationCenter.default.post(name: .trackerOpenURL, object: AppConfig.url(path: path))
  }
}

extension Notification.Name {
  static let trackerOpenURL = Notification.Name("trackerOpenURL")
}
