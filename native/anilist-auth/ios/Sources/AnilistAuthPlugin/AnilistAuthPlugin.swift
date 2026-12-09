import Capacitor
import UIKit
import WebKit

@objc(AnilistAuthPlugin)
public class AnilistAuthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AnilistAuthPlugin"
    public let jsName = "AnilistAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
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
