import AppKit
import CoreText

/// 소냐 메뉴바 시험 앱 (12/24). 메뉴바의 책 아이콘 하나로
/// 링크를 끌어 놓으면 사서에게 맡기고, 마우스를 올리면 말풍선, 누르면 작은 창(웹의 /mini)을 엽니다.
final class TrialApp: NSObject, NSApplicationDelegate {
    private let statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
    private let panel = SoniaPanel()
    private let menu = NSMenu()
    private let page: SoniaPage
    private let miniWindow: MiniWindow
    private let waitingLinks = WaitingLinks()
    private var isHandingOver = false
    private var monitors: [Any] = []
    private var watch: DragWatch?
    private var watchTimer: Timer?
    private var hoverTimer: Timer?
    private var hideTimer: Timer?
    private var saidLinkFound = false
    private var isOfferingDrop = false
    private var isOnIcon = false

    init(home: URL) {
        // 검사할 때는 실제로 로그인된 저장 공간을 열지 않음
        page = SoniaPage(home: home, keepsData: !CommandLine.arguments.contains { $0.hasPrefix("--check") })
        miniWindow = MiniWindow(showing: page.webView)
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        statusItem.button?.image = Self.bookIcon()
        statusItem.button?.setAccessibilityLabel("소냐 시험 앱")
        menu.addItem(withTitle: "소냐 메뉴바 시험 앱", action: nil, keyEquivalent: "")
        menu.addItem(.separator())
        menu.addItem(withTitle: "끝내기", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        statusItem.button?.target = self
        statusItem.button?.action = #selector(iconClicked)
        statusItem.button?.sendAction(on: [.leftMouseUp, .rightMouseUp])
        NSApp.mainMenu = Self.editMenu()

        page.onReady = { [weak self] in
            self?.note("작은 창이 링크를 받을 준비가 됨")
            self?.handOverWaitingLinks()
        }
        page.onSignInStarted = { [weak self] in self?.miniWindow.staysOpen = true }
        page.onSignInFinished = { [weak self] in
            self?.miniWindow.staysOpen = false
            self?.openMiniWindow()
        }

        panel.faceView.onDrop = { [weak self] link in self?.receive(link) }
        statusItem.button?.addTrackingArea(NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .activeAlways, .inVisibleRect], owner: self))

        // 마우스 이벤트는 손쉬운 사용 권한 없이도 받을 수 있음 (키보드만 권한이 필요)
        if let down = NSEvent.addGlobalMonitorForEvents(matching: .leftMouseDown, handler: { [weak self] _ in self?.startWatching() }) { monitors.append(down) }
        // macOS가 아이콘을 대신 그리는 경우 위 신호가 오지 않을 수 있어, 마우스 움직임으로도 봄
        let moved: () -> Void = { [weak self] in
            guard let self else { return }
            self.pointer(isOnIcon: self.iconFrame.insetBy(dx: 0, dy: -1).contains(NSEvent.mouseLocation))
        }
        if let elsewhere = NSEvent.addGlobalMonitorForEvents(matching: .mouseMoved, handler: { _ in moved() }) { monitors.append(elsewhere) }
        if let here = NSEvent.addLocalMonitorForEvents(matching: .mouseMoved, handler: { moved(); return $0 }) { monitors.append(here) }

        // 켜자마자는 macOS가 아이콘을 아직 메뉴바에 놓지 않아 자리가 (0, 0)으로 나옴
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [self] in
            note("켜짐. 아이콘 자리 \(iconFrame) · 화면 \(statusItem.button?.window?.screen?.frame ?? .zero)")
            if CommandLine.arguments.contains("--check-page") { return PageCheck.run() }
            if CommandLine.arguments.contains("--check") { SelfCheck.run(panel: panel, icon: iconFrame) }
        }
    }

    private var iconFrame: NSRect { statusItem.button?.window?.frame ?? .zero }

    // ── 누르기 ──

    @objc private func iconClicked() {
        if NSApp.currentEvent?.type == .rightMouseUp || NSApp.currentEvent?.modifierFlags.contains(.control) == true {
            menu.popUp(positioning: nil, at: NSPoint(x: 0, y: (statusItem.button?.bounds.height ?? 24) + 4), in: statusItem.button)
        // 열린 채로 아이콘을 누르면 창이 먼저 닫히므로, 방금 닫힌 것이면 다시 열지 않음
        } else if miniWindow.isVisible || Date().timeIntervalSince(miniWindow.closedAt) < 0.3 {
            miniWindow.close()
        } else {
            openMiniWindow()
        }
    }

    private func openMiniWindow() {
        hoverTimer?.invalidate()
        hideTimer?.invalidate()
        panel.orderOut(nil)
        page.reloadIfFailed()
        miniWindow.open(below: iconFrame, on: statusItem.button?.window?.screen)
    }

    /// 메뉴바 앱에는 위쪽 메뉴가 없어서, 이것이 없으면 작은 창에서 ⌘V · ⌘C · ⌘A가 듣지 않음
    private static func editMenu() -> NSMenu {
        let edit = NSMenu(title: "편집")
        edit.addItem(withTitle: "실행 취소", action: Selector(("undo:")), keyEquivalent: "z")
        edit.addItem(withTitle: "오려두기", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "복사하기", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "붙여넣기", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "모두 선택", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let holder = NSMenuItem()
        holder.submenu = edit
        let main = NSMenu()
        main.addItem(NSMenuItem())
        main.addItem(holder)
        return main
    }

    // ── 드래그 알아채기 ──

    /// 누르고 있는 동안만 0.05초마다 봄. 끄는 도중에는 앱에 따라 이동 이벤트가 오지 않을 수 있어서
    private func startWatching() {
        watchTimer?.invalidate()
        saidLinkFound = false
        watch = DragWatch(countWhenPressed: NSPasteboard(name: .drag).changeCount)
        watchTimer = Timer(timeInterval: 0.05, repeats: true) { [weak self] _ in self?.look() }
        RunLoop.main.add(watchTimer!, forMode: .common)
    }

    private func look() {
        guard NSEvent.pressedMouseButtons & 1 == 1 else { return stopWatching() }
        let board = NSPasteboard(name: .drag)
        guard let watch, watch.hasStarted(countNow: board.changeCount) else { return }
        guard DragWatch.looksLikeLink(board.types ?? []) else { return }
        if !saidLinkFound { saidLinkFound = true; note("링크 드래그를 알아챔") }
        let near = DragWatch.isNear(NSEvent.mouseLocation, icon: iconFrame)
        if near && !isOfferingDrop {
            note("아이콘 근처 → 놓는 공간을 내림")
            show(.dropHere(isOver: false))
            isOfferingDrop = true
        } else if !near && isOfferingDrop {
            isOfferingDrop = false
            panel.orderOut(nil)
        }
    }

    private func stopWatching() {
        watchTimer?.invalidate()
        // 놓은 순간과 마우스를 뗀 순간이 겹치므로, 받을 틈을 조금 준 뒤 닫음
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { [weak self] in
            guard let self, self.isOfferingDrop else { return }
            self.isOfferingDrop = false
            self.panel.orderOut(nil)
        }
    }

    private func receive(_ link: String?) {
        isOfferingDrop = false
        note(link == nil ? "놓았지만 링크가 아님" : "링크를 받음")
        guard let link else { return show(.says("링크만 받을 수 있어요."), hideAfter: 3) }
        waitingLinks.add(link)
        if page.isReady {
            show(.says("읽어 보는 중이에요…"))
            handOverWaitingLinks()
        } else {
            // 로그인 전이거나 화면을 여는 중. 링크는 들고 있다가 준비되면 꽂음
            openMiniWindow()
            show(.says("링크를 받아 뒀어요.\n도서관이 열리면 꽂을게요."), hideAfter: 5)
        }
    }

    /// 받아 둔 링크를 하나씩 사서에게. 꽂은 뒤에만 지움
    private func handOverWaitingLinks() {
        guard !isHandingOver else { return }
        isHandingOver = true
        Task { @MainActor in
            defer { isHandingOver = false }
            while let link = waitingLinks.all.first {
                guard let answer = await page.give(link) else {
                    note("화면이 받지 못함. 링크는 들고 있음")
                    if !isOfferingDrop { panel.orderOut(nil) }
                    return
                }
                waitingLinks.remove(link)
                note("사서가 받음\(answer.needsAttention ? " (고를 것이 있음)" : "")")
                if isOfferingDrop { continue } // 다음 링크를 끌고 있는 중이면 놓는 공간을 가리지 않음
                if answer.needsAttention { openMiniWindow() } else if !miniWindow.isVisible { show(.says(answer.text), hideAfter: 5) }
            }
        }
    }

    // ── 호버 ──

    // NSResponder가 아닌 클래스라 Objective-C 이름을 직접 적어야 함. 안 적으면 mouseEnteredWith: 가 되어 신호가 오지 않음
    @objc(mouseEntered:) func mouseEntered(with event: NSEvent) { pointer(isOnIcon: true) }
    @objc(mouseExited:) func mouseExited(with event: NSEvent) { pointer(isOnIcon: false) }

    /// 두 길(아이콘의 신호 · 마우스 움직임)에서 불리므로, 바뀌었을 때만 움직임
    private func pointer(isOnIcon: Bool) {
        guard isOnIcon != self.isOnIcon else { return }
        self.isOnIcon = isOnIcon
        hoverTimer?.invalidate()
        guard isOnIcon else {
            if !isOfferingDrop && !isHandingOver { hideTimer?.invalidate(); panel.orderOut(nil) }
            return
        }
        // 메뉴바는 마우스가 자주 지나가는 자리라 0.5초 머물렀을 때만
        hoverTimer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: false) { [weak self] _ in
            guard let self, self.isOnIcon, !self.isHandingOver, !self.miniWindow.isVisible, NSEvent.pressedMouseButtons == 0 else { return }
            self.note("호버 → 말풍선")
            self.show(.says("정리할 게 있다면\n언제든 맡겨 주세요!"), hideAfter: 4)
        }
    }

    private func show(_ face: PanelFace, hideAfter seconds: TimeInterval? = nil) {
        hideTimer?.invalidate()
        panel.show(face, below: iconFrame, on: statusItem.button?.window?.screen)
        if let seconds { hideTimer = Timer.scheduledTimer(withTimeInterval: seconds, repeats: false) { [weak self] _ in self?.panel.orderOut(nil) } }
    }

    /// 무엇이 됐는지만 남김. 링크 주소는 적지 않음
    private func note(_ text: String) {
        print("\(Date().formatted(date: .omitted, time: .standard)) \(text)")
        fflush(stdout)
    }

    /// 12칸 도트로 그린 책. 템플릿 그림이라 메뉴바가 밝든 어둡든 색이 맞음
    private static func bookIcon() -> NSImage {
        let dots = ["............", ".####..####.", "#....##....#", "#.##.##.##.#", "#....##....#", "#.##.##.##.#", "#....##....#", "#.##.##.##.#", "#....##....#", "#####..#####", ".....##.....", "............"]
        let image = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { _ in
            NSGraphicsContext.current?.shouldAntialias = false
            NSColor.black.setFill()
            for (y, row) in dots.enumerated() { for (x, dot) in row.enumerated() where dot == "#" { NSRect(x: Double(x) * 1.5, y: Double(y) * 1.5, width: 1.5, height: 1.5).fill() } }
            return true
        }
        image.isTemplate = true
        return image
    }
}

for name in ["Galmuri11"] {
    if let url = Bundle.main.url(forResource: name, withExtension: "ttf") { CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil) }
}
let app = NSApplication.shared
/// 시험할 때는 `--home http://localhost:5173`처럼 내 컴퓨터의 소냐를 띄움
let homeArgument = CommandLine.arguments.firstIndex(of: "--home").flatMap { CommandLine.arguments.dropFirst($0 + 1).first }
let home = URL(string: homeArgument ?? "https://sonia.jikim-true.workers.dev")!
let trial = TrialApp(home: home)
app.delegate = trial
app.setActivationPolicy(.accessory)
app.run()
