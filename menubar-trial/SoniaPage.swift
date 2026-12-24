import AppKit
import AuthenticationServices
import WebKit

/// 소냐의 작은 창(웹의 /mini)을 띄우고 화면과 말을 주고받는 곳. 웹 쪽 짝은 app/src/adapters/MenuBarApp.ts
/// 맡기고 분류하고 저장하는 일은 모두 웹 코드가 합니다. 앱은 링크를 건네고 답을 보여 주기만 합니다.
final class SoniaPage: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate, ASWebAuthenticationPresentationContextProviding {
    struct Answer { let text: String; let needsAttention: Bool }

    let webView: WKWebView
    private let home: URL
    private(set) var isReady = false
    /// 화면이 링크를 받을 준비가 됐을 때 (도서관이 열림)
    var onReady: (() -> Void)?
    var onSignInStarted: (() -> Void)?
    var onSignInFinished: (() -> Void)?
    /// 로그인 주소 열기. 시험에서는 진짜 브라우저 대신 정해 둔 답을 넣음
    var openSignIn: ((URL, @escaping (URL?) -> Void) -> Void)?
    private var signInSession: ASWebAuthenticationSession?
    private var loadFailed = false

    init(home: URL, keepsData: Bool = true) {
        self.home = home
        let setup = WKWebViewConfiguration()
        setup.websiteDataStore = keepsData ? .default() : .nonPersistent()
        // 창이 닫혀 있어도 놓은 링크를 읽고 서버에 올려야 하므로 쉬게 두지 않음
        setup.preferences.inactiveSchedulingPolicy = .none
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 380, height: 430), configuration: setup)
        super.init()
        setup.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "sonia")
        webView.navigationDelegate = self
        webView.uiDelegate = self
        load()
    }

    func load() {
        isReady = false
        loadFailed = false
        webView.load(URLRequest(url: home.appending(path: "mini")))
    }

    /// 인터넷이 끊겨 못 열었던 화면을 다시 엶
    func reloadIfFailed() { if loadFailed { load() } }

    /// 링크를 사서에게 건넴. nil이면 화면이 받지 못한 것이라 앱이 계속 들고 있어야 함
    func give(_ link: String) async -> Answer? {
        guard isReady else { return nil }
        let result = try? await webView.callAsyncJavaScript("return await window.soniaMenuBar.give(link)", arguments: ["link": link], contentWorld: .page)
        guard let answer = result as? [String: Any], let text = answer["text"] as? String else { return nil }
        return Answer(text: text, needsAttention: answer["needsAttention"] as? Bool ?? false)
    }

    private func isHome(_ url: URL?) -> Bool {
        url?.scheme == home.scheme && url?.host() == home.host() && url?.port == home.port
    }

    // ── 화면이 앱에 하는 말 ──

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        // 소냐 화면이 한 말만 들음
        guard message.frameInfo.isMainFrame, isHome(message.frameInfo.request.url), let body = message.body as? [String: Any] else { return replyHandler(nil, "모르는 화면") }
        switch body["kind"] as? String {
        case "ready":
            isReady = true
            replyHandler(nil, nil)
            onReady?()
        case "notReady":
            isReady = false
            replyHandler(nil, nil)
        case "signIn":
            guard let url = (body["url"] as? String).flatMap(URL.init(string:)) else { return replyHandler(nil, "로그인 주소가 없음") }
            onSignInStarted?()
            (openSignIn ?? signInWithBrowser)(url) { [weak self] cameBackTo in
                replyHandler(cameBackTo?.absoluteString ?? NSNull(), nil)
                self?.onSignInFinished?()
            }
        default:
            replyHandler(nil, "모르는 말")
        }
    }

    /// 맥의 기본 브라우저에서 로그인. 이미 Google에 로그인된 브라우저면 계정만 고르면 됨
    private func signInWithBrowser(_ url: URL, done: @escaping (URL?) -> Void) {
        guard url.scheme == "https", url.host()?.hasSuffix(".supabase.co") == true else { return done(nil) }
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "sonia") { cameBackTo, _ in DispatchQueue.main.async { done(cameBackTo) } }
        session.presentationContextProvider = self
        signInSession = session
        if !session.start() { done(nil) }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { webView.window ?? ASPresentationAnchor() }

    // ── 화면 이동 ──

    /// 이 창은 소냐의 작은 창만 띄움. 다른 주소는 브라우저로 보냄
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard action.targetFrame?.isMainFrame == true, !isHome(action.request.url) else { return decisionHandler(.allow) }
        openInBrowser(action.request.url)
        decisionHandler(.cancel)
    }

    /// window.open (도서관 열기 · 추천 제목 · 개인정보 안내) → 맥의 기본 브라우저
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        openInBrowser(action.request.url)
        return nil
    }

    var openInBrowser: (URL?) -> Void = { url in
        guard let url, url.scheme == "https" || url.scheme == "http" else { return }
        NSWorkspace.shared.open(url)
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { isReady = false }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { loadFailed = true }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }
}
