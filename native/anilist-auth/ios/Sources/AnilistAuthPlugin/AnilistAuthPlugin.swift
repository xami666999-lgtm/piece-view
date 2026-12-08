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
        if let hash = raw.split(separator: "#", maxSplits: 1).last, raw.contains("#") {
            let query = String(hash)
            if let value = URLComponents(string: "https://x/?" + query)?.queryItems?.first(where: { $0.name == "access_token" })?.value, !value.isEmpty {
                return value
            }
        }
        if let range = raw.range(of: #"eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}"#, options: .regularExpression) {
            return String(raw[range])
        }
        return nil
    }

    deinit {
        timer?.invalidate()
    }
}
