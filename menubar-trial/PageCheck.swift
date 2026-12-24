import AppKit
import WebKit

/// 화면과 앱이 이어지는지 처음부터 끝까지 시험 (`--check-page --home <소냐 주소> <그림 폴더>`).
/// 저장하지 않는 빈 화면에서 하고, 로그인은 진짜 브라우저 대신 정해 둔 답을 넣습니다. 서버 흉내가 있는 소냐가 필요합니다.
enum PageCheck {
    private static var keep: [Any] = []

    static func run() {
        let page = SoniaPage(home: home, keepsData: false)
        let window = MiniWindow(showing: page.webView)
        keep = [page, window]
        let folder = CommandLine.arguments.last!
        var failed = 0
        func check(_ what: String, _ ok: Bool) { print(ok ? "  ok  \(what)" : "  실패 \(what)"); fflush(stdout); if !ok { failed += 1 } }
        @MainActor func read(_ script: String) async -> String { (try? await page.webView.callAsyncJavaScript("return String(\(script))", contentWorld: .page) as? String) ?? "" }
        @MainActor func waitUntil(_ script: String) async -> Bool {
            for _ in 0..<80 { if await read(script) == "true" { return true }; try? await Task.sleep(for: .milliseconds(100)) }
            return false
        }
        @MainActor func picture(_ name: String) async {
            guard let image = try? await page.webView.takeSnapshot(configuration: nil), let data = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: data) else { return }
            try? bitmap.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: "\(folder)/\(name).png"))
        }
        var openedUrls: [URL] = []
        page.openInBrowser = { if let url = $0 { openedUrls.append(url) } }
        var askedUrl: URL?
        page.openSignIn = { url, done in askedUrl = url; done(URL(string: "sonia://signed-in?code=test-code")) }

        Task { @MainActor in
            check("로그인하기 전에는 로그인 화면", await waitUntil("!!document.querySelector('.consent')"))
            check("로그인 전에는 링크를 받지 않고 들고 있음", await page.give("https://example.com/early") == nil)
            await picture("signin")
            check("동의 전에는 로그인 단추가 꺼져 있음", await read("document.querySelector('.consent button').disabled") == "true")
            _ = await read("document.querySelector('.consent input').click()")
            _ = await waitUntil("!document.querySelector('.consent button').disabled")
            _ = await read("document.querySelector('.consent button').click()")
            check("로그인하면 서버의 도서관이 열림", await waitUntil("!!document.querySelector('textarea')"))
            check("앱으로 돌아올 주소로 로그인을 부탁함", askedUrl?.query()?.removingPercentEncoding?.contains("redirect_to=sonia://signed-in") == true)
            for _ in 0..<30 where !page.isReady { try? await Task.sleep(for: .milliseconds(100)) }
            check("받을 준비를 알림", page.isReady)

            // 창을 한 번도 열지 않은 채로 맡김 (메뉴바에 놓는 경우)
            let start = Date()
            let answer = await page.give("https://example.com/career-interview")
            print("      답(\(String(format: "%.1f", Date().timeIntervalSince(start)))초): \(answer?.text.replacingOccurrences(of: "\n", with: " / ") ?? "없음")")
            check("창이 닫혀 있어도 사서가 받음", answer?.text.contains("새로운 도서에 꽂았어요") == true)
            check("서버에도 올라감", await waitUntil("(await (await fetch('/fake-cloud')).text()).includes('career-interview')"))
            check("같은 링크는 이미 맡겼다고 함", await page.give("https://example.com/career-interview")?.text.contains("이미 맡겨") == true)

            window.open(below: NSRect(x: 600, y: 900, width: 30, height: 24), on: NSScreen.main)
            check("창에 글을 칠 수 있음", window.canBecomeKey)
            try? await Task.sleep(for: .milliseconds(400))
            await picture("desk")
            _ = await read("[...document.querySelectorAll('.minifoot button')].find(b => b.textContent === '도서관 열기').click()")
            try? await Task.sleep(for: .milliseconds(300))
            check("도서관 열기는 맥의 브라우저로", openedUrls.first?.path() == "/")
            check("작은 창은 그대로 있음", await read("location.pathname").hasPrefix("/mini") == true)

            // AI 도움: 키를 넣으면 앱에서 맡긴 링크도 사서가 읽음
            @MainActor func press(_ label: String) async { _ = await read("[...document.querySelectorAll('button')].find(b => b.textContent.trim().startsWith('\(label)'))?.click()") }
            @MainActor func typeKey(_ key: String) async {
                _ = await read("(() => { const box = document.querySelector('#set-key'); box.value = '\(key)'; box.dispatchEvent(new Event('input', { bubbles: true })) })()")
                try? await Task.sleep(for: .milliseconds(100))
            }
            await press("설정")
            check("설정에 키를 넣는 칸이 있음", await waitUntil("!!document.querySelector('#set-key')"))
            _ = await read("document.querySelector('.miniset input[type=checkbox]').click()")
            await typeKey("sk-wrong")
            await picture("settings")
            await press("연결 확인")
            check("틀린 키는 남기지 않음", await waitUntil("!!document.querySelector('.ferr') && localStorage.getItem('sonia.openai-key') === null"))
            await typeKey("sk-fake-check")
            await press("연결 확인")
            check("맞는 키면 켜짐", await waitUntil("document.body.innerText.includes('AI 도움을 켰어요')"))
            let byAi = await page.give("https://example.com/contest")
            print("      답: \(byAi?.text.replacingOccurrences(of: "\n", with: " / ") ?? "없음")")
            check("설정을 보는 중에도 받고, 페이지를 읽어 할 일로 나눔", byAi?.text.contains("할 일 2개") == true && byAi?.needsAttention == false)
            check("헷갈리면 창을 열어 묻게 함", await page.give("https://example.com/unsure")?.needsAttention == true)
let uploaded = await waitUntil("(await (await fetch('/fake-cloud')).text()).includes('/unsure')")
            let keyInCloud = await read("(await (await fetch('/fake-cloud')).text()).includes('sk-fake')")
            check("키는 서버로 가지 않음", uploaded && keyInCloud == "false")
            await press("닫기")
            _ = await waitUntil("!!document.querySelector('textarea')")
            await picture("asking")
            await press("설정")
            _ = await waitUntil("!!document.querySelector('.miniset')")
            await press("로그아웃")
            check("로그아웃하면 이 맥의 키도 지우고 로그인 화면으로", await waitUntil("!!document.querySelector('.consent a[href=\"/privacy.html\"]') && localStorage.getItem('sonia.openai-key') === null"))
            check("웹은 로그인된 채로 둠 (이 기기만 로그아웃)", await read("await (await fetch('/fake-logout-scope')).text()") == "\"local\"")
            if failed > 0 { print("      마지막 화면: " + (await read("document.body.innerText + ' | 키 ' + (localStorage.getItem('sonia.openai-key') !== null)")).replacingOccurrences(of: "\n", with: " / ")); await picture("failed") }
            print(failed == 0 ? "모두 통과" : "\(failed)개 실패")
            exit(failed == 0 ? 0 : 1)
        }
    }
}
