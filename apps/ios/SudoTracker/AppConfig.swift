import Foundation

enum AppConfig {
  static let shortcutInbox = "dev.sudosapient.app.inbox"
  static let shortcutMyTasks = "dev.sudosapient.app.mytasks"

  static var origin: URL {
    let raw = (Bundle.main.object(forInfoDictionaryKey: "TRACKER_ORIGIN") as? String)?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    let value = (raw?.isEmpty == false ? raw! : "https://tracker.sudosapient.dev")
    guard let url = URL(string: value), let scheme = url.scheme, scheme == "https" || scheme == "http" else {
      return URL(string: "https://tracker.sudosapient.dev")!
    }
    return url
  }

  static var startURL: URL { origin }

  static func url(path: String) -> URL {
    // A reference that starts with "//" is a network-path URL and would leave this origin.
    var safe = path
    while safe.hasPrefix("//") { safe.removeFirst() }
    if safe.isEmpty { safe = "/" }
    else if !safe.hasPrefix("/") && !safe.hasPrefix("#") && !safe.hasPrefix("?") { safe = "/" + safe }
    guard let resolved = URL(string: safe, relativeTo: origin)?.absoluteURL, isAppURL(resolved) else {
      return origin
    }
    return resolved
  }

  static func isAppURL(_ url: URL) -> Bool {
    guard let host = url.host?.lowercased(), let originHost = origin.host?.lowercased() else { return false }
    return host == originHost
  }

  /* Clerk, Google and Cloudflare stay in the web view so sign-in can finish. Anything else http(s)
     that is not this deployment opens in Safari. */
  static func staysInWebView(_ url: URL) -> Bool {
    guard let scheme = url.scheme?.lowercased() else { return false }
    if scheme == "about" || scheme == "blob" { return true }
    guard scheme == "http" || scheme == "https" else { return false }
    if isAppURL(url) { return true }
    guard let host = url.host?.lowercased() else { return false }
    let allowed = [
      "clerk.accounts.dev",
      "clerk.com",
      "clerk.services",
      "google.com",
      "googleapis.com",
      "gstatic.com",
      "googleusercontent.com",
      "cloudflare.com",
      "challenges.cloudflare.com",
    ]
    return allowed.contains { host == $0 || host.hasSuffix(".\($0)") }
  }
}
