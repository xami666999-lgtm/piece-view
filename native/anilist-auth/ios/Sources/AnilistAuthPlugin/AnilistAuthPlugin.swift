import Capacitor
import UIKit
import WebKit

@objc(AnilistAuthPlugin)
public class AnilistAuthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AnilistAuthPlugin"
    public let jsName = "AnilistAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connectXperience", returnType: CAPPluginReturnPromise)
    ]

    @objc func signIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let controller = AnilistSignInController()
            controller.onToken = { token in
                call.resolve(["token": token])
            }
            controller.onCancel = {
                call.reject("cancelled", "AniList window closed.")
            }
            controller.modalPresentationStyle = .pageSheet
            self.bridge?.viewController?.present(controller, animated: true)
        }
    }

    @objc func connectXperience(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let controller = XperienceSignInController()
            controller.onManifest = { url in
                call.resolve(["manifestUrl": url])
            }
            controller.onCancel = {
                call.reject("cancelled", "Xperience window closed.")
            }
            controller.modalPresentationStyle = .pageSheet
            self.bridge?.viewController?.present(controller, animated: true)
        }
    }
}

final class AnilistSignInController: UIViewController, WKNavigationDelegate {
    var onToken: ((String) -> Void)?
    var onCancel: (() -> Void)?
    private var web: WKWebView!
    private var timer: Timer?
    private var done = false
    private let startURL = "https://anilist.co/api/v2/oauth/authorize?client_id=59459&response_type=token&redirect_uri=https%3A%2F%2Fanilist.co%2Fapi%2Fv2%2Foauth%2Fpin"

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let close = UIButton(type: .system)
        close.setTitle("Close", for: .normal)
        close.setTitleColor(.white, for: .normal)
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        close.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(close)

        web = WKWebView(frame: .zero)
        web.navigationDelegate = self
        web.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            close.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            close.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            web.topAnchor.constraint(equalTo: close.bottomAnchor, constant: 8),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        if let url = URL(string: startURL) {
            web.load(URLRequest(url: url))
        }
        timer = Timer.scheduledTimer(withTimeInterval: 0.8, repeats: true) { [weak self] _ in
            self?.look()
        }
    }

    @objc private func closeTapped() {
        finish(token: nil)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let href = navigationAction.request.url?.absoluteString ?? ""
        if let token = Self.token(from: href) {
            decisionHandler(.cancel)
            finish(token: token)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        look()
    }

    private func look() {
        if done { return }
        let href = web.url?.absoluteString ?? ""
        if let token = Self.token(from: href) {
            finish(token: token)
            return
        }
        web.evaluateJavaScript("(() => { const bits = [location.href]; if (document.body) bits.push(document.body.innerText); document.querySelectorAll('input,textarea,code').forEach((el) => bits.push(el.value || el.textContent || '')); return bits.join('\\n'); })()") { [weak self] result, _ in
            guard let self, !self.done else { return }
            let text = (result as? String) ?? ""
            if let token = Self.token(from: href + "\n" + text) {
                self.finish(token: token)
            }
        }
    }

    private func finish(token: String?) {
        if done { return }
        done = true
        timer?.invalidate()
        dismiss(animated: true) {
            if let token, !token.isEmpty {
                self.onToken?(token)
            } else {
                self.onCancel?()
            }
        }
    }

    private static func token(from raw: String) -> String? {
        let blob = raw.removingPercentEncoding.map { raw + "\n" + $0 } ?? raw
        if let match = blob.range(of: #"access_token=([^&\s"'#<>]+)"#, options: .regularExpression) {
            let piece = String(blob[match]).replacingOccurrences(of: "access_token=", with: "")
            return piece.removingPercentEncoding ?? piece
        }
        guard blob.range(of: "oauth/pin", options: .caseInsensitive) != nil else { return nil }
        if let range = blob.range(of: #"eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}"#, options: .regularExpression) {
            return String(blob[range])
        }
        return nil
    }

    deinit {
        timer?.invalidate()
    }
}

final class XperienceSignInController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
    var onManifest: ((String) -> Void)?
    var onCancel: (() -> Void)?
    private var web: WKWebView!
    private var done = false
    private let profile = "7cf7ba69-15c0-421a-a889-89410fe38a3c"

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        let close = UIButton(type: .system)
        close.setTitle("Close", for: .normal)
        close.setTitleColor(.white, for: .normal)
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)
        close.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(close)

        let config = WKWebViewConfiguration()
        let hook = """
        (function(){
          if (window.__pvHook) return;
          window.__pvHook = true;
          var orig = window.fetch;
          window.fetch = function() {
            var args = arguments;
            return orig.apply(this, args).then(function(res) {
              try {
                var url = String((args[0] && args[0].url) || args[0] || "");
                if (url.indexOf("/manifest-key") !== -1) {
                  res.clone().json().then(function(json) {
                    if (json && json.key) window.webkit.messageHandlers.pvkey.postMessage(String(json.key));
                  }).catch(function(){});
                }
              } catch (e) {}
              return res;
            });
          };
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source: hook, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(self, name: "pvkey")
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            close.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 8),
            close.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
            web.topAnchor.constraint(equalTo: close.bottomAnchor, constant: 8),
            web.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        if let url = URL(string: "https://xperience-app.com/sign-in?redirect=/profile/\(profile)") {
            web.load(URLRequest(url: url))
        }
    }

    @objc private func closeTapped() {
        finish(url: nil)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "pvkey" else { return }
        let key = String(describing: message.body)
        guard key.range(of: #"^[A-Za-z0-9_-]{6,200}$"#, options: .regularExpression) != nil else { return }
        finish(url: "https://xperience-app.com/manifest/\(profile)/\(key)/manifest.json")
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let href = navigationAction.request.url?.absoluteString ?? ""
        if let url = manifest(from: href) {
            decisionHandler(.cancel)
            finish(url: url)
            return
        }
        decisionHandler(.allow)
    }

    private func manifest(from href: String) -> String? {
        guard let match = href.range(of: #"/manifest/([0-9a-fA-F-]{36})/([^/?#]+)/manifest\.json"#, options: .regularExpression) else { return nil }
        let piece = String(href[match])
        guard piece.lowercased().contains(profile) else { return nil }
        return piece.hasPrefix("http") ? piece : "https://xperience-app.com\(piece)"
    }

    private func finish(url: String?) {
        if done { return }
        done = true
        if #available(iOS 14.0, *) {
            web.configuration.userContentController.removeScriptMessageHandler(forName: "pvkey")
        }
        dismiss(animated: true) {
            if let url, !url.isEmpty {
                self.onManifest?(url)
            } else {
                self.onCancel?()
            }
        }
    }
}
