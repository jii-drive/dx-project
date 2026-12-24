import Foundation

/// 놓았지만 아직 도서관에 꽂지 못한 링크 (로그인 전 · 인터넷 끊김). 앱을 껐다 켜도 남고, 꽂으면 지웁니다.
struct WaitingLinks {
    private let store: UserDefaults
    private let key = "waitingLinks"
    init(store: UserDefaults = .standard) { self.store = store }

    var all: [String] { store.stringArray(forKey: key) ?? [] }
    func add(_ link: String) { if !all.contains(link) { store.set(all + [link], forKey: key) } }
    func remove(_ link: String) { store.set(all.filter { $0 != link }, forKey: key) }
}
