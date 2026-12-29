import SwiftUI
import WebKit

struct TrackerRootView: View {
  @StateObject private var model = TrackerModel()

  var body: some View {
    ZStack {
      Color(uiColor: .systemBackground).ignoresSafeArea()
      TrackerWebView(model: model)
      if model.failed {
        VStack(spacing: 16) {
          Text("Sudo Tracker")
            .font(.title2.weight(.medium))
          Text("Can't reach the workspace. Check the connection and try again.")
            .multilineTextAlignment(.center)
            .foregroundStyle(.secondary)
          Button("Try again") { model.reload() }
            .buttonStyle(.borderedProminent)
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(uiColor: .systemBackground))
      }
    }
    .onReceive(NotificationCenter.default.publisher(for: .trackerOpenURL)) { note in
      if let url = note.object as? URL { model.open(url) }
    }
  }
}

final class TrackerModel: ObservableObject {
  @Published var failed = false
  weak var webView: WKWebView?

  func reload() {
    failed = false
    if let webView, webView.url != nil {
      webView.reload()
    } else {
      webView?.load(URLRequest(url: AppConfig.startURL))
    }
  }

  func open(_ url: URL) {
    failed = false
    let target: URL
    if url.scheme == "sudotracker" {
      let path = url.path.isEmpty ? "/" : url.path
      let hash = url.fragment.map { "#\($0)" } ?? ""
      target = AppConfig.url(path: path + hash)
      guard AppConfig.isAppURL(target) else { return }
    } else if AppConfig.isAppURL(url) {
      target = url
    } else {
      return
    }
    webView?.load(URLRequest(url: target))
  }
}
