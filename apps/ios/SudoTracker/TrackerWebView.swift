import SwiftUI
import WebKit

struct TrackerWebView: UIViewRepresentable {
  @ObservedObject var model: TrackerModel

  func makeCoordinator() -> Coordinator { Coordinator(model: model) }

  func makeUIView(context: Context) -> WKWebView {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .default()
    config.allowsInlineMediaPlayback = true
    config.defaultWebpagePreferences.allowsContentJavaScript = true
    let view = WKWebView(frame: .zero, configuration: config)
    view.navigationDelegate = context.coordinator
    view.uiDelegate = context.coordinator
    view.allowsBackForwardNavigationGestures = true
    view.scrollView.contentInsetAdjustmentBehavior = .automatic
    view.backgroundColor = .systemBackground
    view.isOpaque = false
    let refresh = UIRefreshControl()
    refresh.addTarget(context.coordinator, action: #selector(Coordinator.pulled), for: .valueChanged)
    view.scrollView.refreshControl = refresh
    context.coordinator.webView = view
    context.coordinator.refresh = refresh
    model.webView = view
    view.load(URLRequest(url: AppConfig.startURL))
    return view
  }

  func updateUIView(_ view: WKWebView, context: Context) {
    model.webView = view
  }

  final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
    let model: TrackerModel
    weak var webView: WKWebView?
    weak var refresh: UIRefreshControl?

    init(model: TrackerModel) { self.model = model }

    @objc func pulled() { webView?.reload() }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      refresh?.endRefreshing()
      model.failed = false
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
      refresh?.endRefreshing()
      if (error as NSError).code != NSURLErrorCancelled { model.failed = true }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
      refresh?.endRefreshing()
      if (error as NSError).code != NSURLErrorCancelled { model.failed = true }
    }

    func webView(
      _ webView: WKWebView,
      decidePolicyFor navigationAction: WKNavigationAction,
      decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
      guard let url = navigationAction.request.url else {
        decisionHandler(.allow)
        return
      }
      if AppConfig.staysInWebView(url) {
        decisionHandler(.allow)
        return
      }
      if let scheme = url.scheme?.lowercased(), scheme != "http", scheme != "https" {
        UIApplication.shared.open(url)
        decisionHandler(.cancel)
        return
      }
      UIApplication.shared.open(url)
      decisionHandler(.cancel)
    }

    func webView(
      _ webView: WKWebView,
      createWebViewWith configuration: WKWebViewConfiguration,
      for navigationAction: WKNavigationAction,
      windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
      if let url = navigationAction.request.url {
        if AppConfig.staysInWebView(url) {
          webView.load(URLRequest(url: url))
        } else {
          UIApplication.shared.open(url)
        }
      }
      return nil
    }
  }
}
