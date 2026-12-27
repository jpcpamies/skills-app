// Skills — every AI skill you have, in one place.
//
// The whole interface is a local web app (src/web) shown in a WKWebView. This file is
// the native shell around it:
// - window and menus;
// - the bridge the web app calls (`webkit.messageHandlers.native.postMessage({cmd, …})`):
//   saved settings and the cache of generated cards (JSON in Application Support),
//   folder picking, listing and reading the skill folders, copying a skill into the
//   user's folder;
// - updates: Sparkle (Contents/Frameworks) reads the feed named in Info.plist at launch and
//   once a day, and installs a newer version when the user says so;
// - Claude: the app never talks to Anthropic itself and never sees credentials. It runs
//   the Claude Code command (`claude -p`) that the user has installed and signed in to,
//   and streams its answer back to the web app.
//
// Development helpers:
//   Skills --snapshot out.png [--delay 2.5] [--eval "js"] [--state file.json] [--size 1240x820] [--appearance dark]
// loads the app, optionally runs some JavaScript, prints window.__out, writes a PNG and quits.
//   SKILLS_CLAUDE_BIN=/path/to/fake-claude   uses that executable instead of the real one.
import AppKit
import WebKit
import Sparkle

// MARK: - Paths and arguments

let fm = FileManager.default
let home = fm.homeDirectoryForCurrentUser.path
/// Where «~» points when reading skills. Only differs from `home` for demos and tests, to show
/// the app with a made-up library instead of the real one.
let dataHome = ProcessInfo.processInfo.environment["SKILLS_HOME"] ?? home

func argument(_ name: String) -> String? {
    let args = CommandLine.arguments
    guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
    return args[i + 1]
}

/// The app was called «Archivador Skills» up to 0.1.3. What it left under that name is taken over.
/// The bundle identifier is still the old one on purpose: it is how an installed copy recognises
/// its update and how macOS knows it is the same app. Nobody sees it.
let formerName = "Archivador Skills"

/// Demos and tests bring their own library or settings: the user's own files are left alone.
let isolated = argument("--snapshot") != nil || argument("--state") != nil || ProcessInfo.processInfo.environment["SKILLS_HOME"] != nil

let supportDir: URL = {
    let base = isolated ? fm.temporaryDirectory : fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let dir = base.appendingPathComponent("Skills")
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    if !isolated {
        // Settings and cards move over once, one by one; nothing already there is replaced.
        let former = base.appendingPathComponent(formerName)
        for name in (try? fm.contentsOfDirectory(atPath: former.path)) ?? [] {
            let target = dir.appendingPathComponent(name)
            if !fm.fileExists(atPath: target.path) { try? fm.moveItem(at: former.appendingPathComponent(name), to: target) }
        }
        if (try? fm.contentsOfDirectory(atPath: former.path))?.isEmpty == true { try? fm.removeItem(at: former) }
        let defaults = UserDefaults.standard, frame = "NSWindow Frame Skills.main"
        if defaults.object(forKey: frame) == nil, let old = defaults.object(forKey: "NSWindow Frame ArchivadorSkills.main") { defaults.set(old, forKey: frame) }
    }
    return dir
}()

/// Settings: the folders of each app, exclusions, model. One small JSON file.
let stateURL: URL = argument("--state").map { URL(fileURLWithPath: $0) } ?? supportDir.appendingPathComponent("ajustes.json")

/// What Claude wrote about each skill (summary, description, diagram). One JSON file per skill.
let cacheDir: URL = {
    let dir = stateURL.deletingLastPathComponent().appendingPathComponent(argument("--state") == nil ? "fichas" : "fichas-" + stateURL.deletingPathExtension().lastPathComponent)
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
}()

/// Claude runs here, away from any project, so no project instructions leak into its answers.
let workDir: URL = {
    let dir = supportDir.appendingPathComponent("trabajo")
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
}()

let webDir = Bundle.main.resourceURL!.appendingPathComponent("web")

func expand(_ path: String) -> String {
    if path == "~" { return dataHome }
    if path.hasPrefix("~/") { return dataHome + String(path.dropFirst(1)) }
    return path
}

/// Places where the apps keep what they have installed. Read-only for this app.
let knownRoots: [String] = [
    "~/.claude/skills",
    "~/.claude/scheduled-tasks",
    "~/.codex/skills",
    "~/Documents/Claude/Scheduled",
    "~/Library/Application Support/Claude/local-agent-mode-sessions/skills-plugin",
].map(expand)

// MARK: - Files

func readText(_ url: URL, cap: Int) -> String? {
    guard let handle = try? FileHandle(forReadingFrom: url) else { return nil }
    defer { try? handle.close() }
    let data = handle.readData(ofLength: cap)
    if let s = String(data: data, encoding: .utf8) { return s }
    return String(decoding: data, as: UTF8.self)
}

/// The folders the user added, straight from the settings file.
func userFolders() -> [String] {
    guard let data = try? Data(contentsOf: stateURL),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let folders = json["folders"] as? [String: Any] else { return [] }
    return folders.values.flatMap { ($0 as? [String]) ?? [] }.map(expand)
}

/// The repositories where the user let the app create folders (asked once, in the app).
func writableFolders() -> [String] {
    guard let data = try? Data(contentsOf: stateURL),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let list = json["writeAllowed"] as? [String] else { return [] }
    let mine = Set(userFolders().map { URL(fileURLWithPath: $0).standardizedFileURL.path })
    return list.map { URL(fileURLWithPath: expand($0)).standardizedFileURL.path }.filter { mine.contains($0) }
}

/// The web app may only read inside the user's folders and the known install places.
func isReadable(_ path: String) -> Bool {
    let p = URL(fileURLWithPath: expand(path)).standardizedFileURL.path
    return (knownRoots + userFolders()).contains { root in
        let r = URL(fileURLWithPath: root).standardizedFileURL.path
        return p == r || p.hasPrefix(r + "/")
    }
}

let skippedNames: Set<String> = ["node_modules", "__pycache__", ".git", ".trash", ".backups", ".venv", "venv", "dist", "build"]

/// Everything inside `root`, down to `depth` levels. Symbolic links are reported with
/// where they point, and not followed.
func tree(root: String, depth: Int) -> [String: Any] {
    let rootURL = URL(fileURLWithPath: expand(root)).standardizedFileURL
    var isDir: ObjCBool = false
    guard fm.fileExists(atPath: rootURL.path, isDirectory: &isDir), isDir.boolValue else { return ["missing": true, "entries": [[String: Any]]()] }
    var entries: [[String: Any]] = []
    func walk(_ dir: URL, _ rel: String, _ level: Int) {
        guard entries.count < 30000, let names = try? fm.contentsOfDirectory(atPath: dir.path) else { return }
        for name in names.sorted() {
            if name == ".DS_Store" || skippedNames.contains(name) { continue }
            let url = dir.appendingPathComponent(name)
            let r = rel.isEmpty ? name : rel + "/" + name
            guard let attrs = try? fm.attributesOfItem(atPath: url.path) else { continue }
            let type = attrs[.type] as? FileAttributeType
            var entry: [String: Any] = ["rel": r, "mtime": ((attrs[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0) * 1000]
            if type == .typeSymbolicLink {
                entry["link"] = url.resolvingSymlinksInPath().path
                var d: ObjCBool = false
                entry["dir"] = fm.fileExists(atPath: url.path, isDirectory: &d) && d.boolValue
                entries.append(entry)
            } else if type == .typeDirectory {
                entry["dir"] = true
                entries.append(entry)
                if level < depth && !name.hasPrefix(".") { walk(url, r, level + 1) }
            } else {
                entry["dir"] = false
                entry["size"] = (attrs[.size] as? NSNumber)?.intValue ?? 0
                entries.append(entry)
            }
        }
    }
    walk(rootURL, "", 1)
    return ["missing": false, "root": rootURL.path, "entries": entries]
}

/// When each scheduled task runs. The Claude app keeps that apart from the task's text, in one small
/// file per account, among the records of its sessions: only those files are opened, and only the
/// fields named here leave this function.
func taskSchedule() -> [String: Any] {
    var found = false
    var tasks: [String: (seen: Date, task: [String: Any])] = [:]
    for (folder, kind) in [("claude-code-sessions", "code"), ("local-agent-mode-sessions", "cowork")] {
        let root = expand("~/Library/Application Support/Claude/" + folder)
        for account in (try? fm.contentsOfDirectory(atPath: root)) ?? [] {
            for org in (try? fm.contentsOfDirectory(atPath: root + "/" + account)) ?? [] {
                let file = [root, account, org, "scheduled-tasks.json"].joined(separator: "/")
                guard let data = fm.contents(atPath: file), let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let list = json["scheduledTasks"] as? [[String: Any]] else { continue }
                found = true
                let seen = ((try? fm.attributesOfItem(atPath: file))?[.modificationDate] as? Date) ?? .distantPast
                for t in list {
                    // The same task in two accounts: the file written last knows best.
                    guard let id = t["id"] as? String, (tasks[id]?.seen ?? .distantPast) <= seen else { continue }
                    var out: [String: Any] = ["id": id, "kind": kind, "enabled": t["enabled"] as? Bool ?? true]
                    for (key, name) in [("displayName", "title"), ("cronExpression", "cron"), ("fireAt", "fireAt"), ("lastRunAt", "last"), ("filePath", "path"), ("cwd", "cwd")] {
                        if let value = t[key], !(value is NSNull) { out[name] = value }
                    }
                    tasks[id] = (seen, out)
                }
            }
        }
    }
    return ["found": found, "tasks": tasks.values.map { $0.task }]
}

/// Folders with skills the user has installed but has not added to the app: the repository a link in
/// ~/.claude/skills points into, and ~/.agents/skills, where the `skills` installer keeps its copies.
func suggestedFolders() -> [[String: Any]] {
    func clean(_ path: String) -> String { URL(fileURLWithPath: path).standardizedFileURL.resolvingSymlinksInPath().path }
    let known = (userFolders() + knownRoots).map(clean), top = clean(dataHome)
    func isKnown(_ path: String) -> Bool { known.contains { path == $0 || path.hasPrefix($0 + "/") } }
    func isSkill(_ path: String) -> Bool { fm.fileExists(atPath: path + "/SKILL.md") }
    /// The repository that holds a skill, or the folder it sits in when there is none.
    func repository(of skill: String) -> String {
        let parent = (skill as NSString).deletingLastPathComponent
        var dir = parent
        while dir.hasPrefix(top + "/") {
            if fm.fileExists(atPath: dir + "/.git") { return dir }
            dir = (dir as NSString).deletingLastPathComponent
        }
        return parent
    }
    let agents = clean(expand("~/.agents/skills"))
    var groups: [String: Set<String>] = [:]
    for root in ["~/.claude/skills", "~/.codex/skills"].map(expand) {
        for name in (try? fm.contentsOfDirectory(atPath: root)) ?? [] where !name.hasPrefix(".") {
            let path = root + "/" + name, target = clean(path)
            if (try? fm.destinationOfSymbolicLink(atPath: path)) != nil {
                guard isSkill(target), !isKnown(target) else { continue }
                let repo = repository(of: target)
                if repo != top { groups[repo, default: []].insert(name) }
            } else if !isKnown(agents), isSkill(agents + "/" + name) {
                groups[agents, default: []].insert(name)
            }
        }
    }
    // A repository inside another one: adding the outer folder already brings its skills.
    let paths = Array(groups.keys)
    for inner in paths {
        guard let outer = paths.filter({ inner.hasPrefix($0 + "/") }).min(by: { $0.count < $1.count }), let names = groups.removeValue(forKey: inner) else { continue }
        groups[outer, default: []].formUnion(names)
    }
    return groups.sorted { ($0.value.count, $1.key) > ($1.value.count, $0.key) }.map { ["path": $0.key, "count": $0.value.count] }
}

// MARK: - Claude (through the user's own Claude Code)

/// A GUI app starts with a bare PATH. The user's shell knows where `claude` and `node` live.
let shellPath: String = {
    let fallback = ["\(home)/.npm-global/bin", "\(home)/.local/bin", "\(home)/.claude/local", "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"].joined(separator: ":")
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/bin/zsh")
    p.arguments = ["-ilc", "printf '\\n__PATH__%s__END__\\n' \"$PATH\""]
    let out = Pipe()
    p.standardOutput = out
    p.standardError = FileHandle.nullDevice
    p.standardInput = FileHandle.nullDevice
    do { try p.run() } catch { return fallback }
    let deadline = Date().addingTimeInterval(4)
    while p.isRunning && Date() < deadline { usleep(30_000) }
    if p.isRunning { p.terminate(); return fallback }
    let text = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    if let a = text.range(of: "__PATH__"), let b = text.range(of: "__END__", range: a.upperBound..<text.endIndex) {
        let found = String(text[a.upperBound..<b.lowerBound])
        if !found.isEmpty { return found + ":" + fallback }
    }
    return fallback
}()

func locateClaude() -> String? {
    if let forced = ProcessInfo.processInfo.environment["SKILLS_CLAUDE_BIN"], fm.isExecutableFile(atPath: forced) { return forced }
    for dir in shellPath.split(separator: ":") {
        let candidate = String(dir) + "/claude"
        if fm.isExecutableFile(atPath: candidate) { return candidate }
    }
    return nil
}

func claudeEnvironment() -> [String: String] {
    var env = ProcessInfo.processInfo.environment
    env["PATH"] = shellPath
    // The app uses the user's subscription login, never an API key that happens to be around.
    env.removeValue(forKey: "ANTHROPIC_API_KEY")
    env.removeValue(forKey: "CLAUDECODE")
    return env
}

/// Runs a short command of the claude CLI and returns what it printed.
func runClaude(_ args: [String], timeout: TimeInterval = 20, bin chosen: String? = nil) -> (code: Int32, out: String)? {
    guard let bin = chosen ?? locateClaude() else { return nil }
    let p = Process()
    p.executableURL = URL(fileURLWithPath: bin)
    p.arguments = args
    p.environment = claudeEnvironment()
    p.currentDirectoryURL = workDir
    let out = Pipe()
    p.standardOutput = out
    p.standardError = out
    p.standardInput = FileHandle.nullDevice
    do { try p.run() } catch { return nil }
    let deadline = Date().addingTimeInterval(timeout)
    DispatchQueue.global().async { while p.isRunning && Date() < deadline { usleep(50_000) }; if p.isRunning { p.terminate() } }
    let data = out.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit()
    return (p.terminationStatus, String(decoding: data, as: UTF8.self))
}

/// The scheduled tasks that live in the user's Claude account and not on this Mac. Claude Code can list
/// them (its RemoteTrigger tool), so the app asks it to, with the user's own session. Each page is one
/// run that ends right after that one call: the model never gets to read what comes back, no other tool
/// is there, and nothing that would change a task has permission to run.
func cloudTasks() -> [String: Any] {
    guard let bin = newestClaude() else { return ["ok": false, "error": "no-cli"] }
    var out: [[String: Any]] = [], cursor = "", seen = Set<String>()
    for _ in 0..<6 {
        let input = cursor.isEmpty ? "{\"action\":\"list\"}" : "{\"action\":\"list\",\"cursor\":\"\(cursor)\"}"
        guard let run = runClaude(["-p", "Call RemoteTrigger with \(input) now.", "--model", "claude-haiku-5-5", "--safe-mode", "--strict-mcp-config",
                                   "--tools", "RemoteTrigger", "--max-turns", "1", "--no-session-persistence",
                                   "--system-prompt", "Call the RemoteTrigger tool once, exactly as asked. Nothing else.",
                                   "--output-format", "stream-json", "--verbose"], timeout: 60, bin: bin) else { return ["ok": false, "error": "no-cli"] }
        var page: [String: Any]?, said = ""
        for line in run.out.split(separator: "\n") {
            guard let obj = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] else { continue }
            if let result = obj["tool_use_result"] as? [String: Any], let text = result["json"] as? String {
                page = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any]
            }
            if obj["type"] as? String == "result" { said = obj["result"] as? String ?? "" }
        }
        guard let page, let data = page["data"] as? [[String: Any]] else { return ["ok": false, "error": classify(said)] }
        for t in data {
            // What Claude shows under «Programadas»: not the reminders it sets for itself, nor the routines of its projects.
            guard let id = t["id"] as? String, seen.insert(id).inserted, t["created_kind"] as? String != "reminder", t["created_surface"] as? String != "hearth" else { continue }
            var task: [String: Any] = ["id": id, "title": t["name"] as? String ?? "", "enabled": t["enabled"] as? Bool ?? true]
            task["prompt"] = String(((t["derived_state"] as? [String: Any])?["prompt"] as? String ?? "").prefix(60_000))
            for (key, name) in [("cron_expression", "cron"), ("run_once_at", "fireAt"), ("last_fired_at", "last"), ("next_run_at", "next")] {
                if let value = t[key] as? String, !value.isEmpty { task[name] = value }
            }
            out.append(task)
        }
        guard page["has_more"] as? Bool == true else { return ["ok": true, "tasks": out] }
        // An older Claude Code gives the first page again whatever it is asked: say that there is more.
        guard let next = page["next_cursor"] as? String, next != cursor, next.range(of: "^[A-Za-z0-9+/=_-]{1,1036}$", options: .regularExpression) != nil else { break }
        cursor = next
    }
    return ["ok": true, "tasks": out, "partial": true]
}

/// The Claude app brings its own Claude Code, usually newer than the one in the Terminal.
func newestClaude() -> String? {
    if ProcessInfo.processInfo.environment["SKILLS_CLAUDE_BIN"] != nil { return locateClaude() }
    let root = home + "/Library/Application Support/Claude/claude-code"
    let versions = ((try? fm.contentsOfDirectory(atPath: root)) ?? []).filter { $0.first?.isNumber == true }.sorted { $0.compare($1, options: .numeric) == .orderedDescending }
    for version in versions {
        for build in [""] + ((try? fm.contentsOfDirectory(atPath: root + "/" + version)) ?? []).map({ "/" + $0 }) {
            let bin = root + "/" + version + build + "/claude.app/Contents/MacOS/claude"
            if fm.isExecutableFile(atPath: bin) { return bin }
        }
    }
    return locateClaude()
}

/// Signing in, out of sight: Claude Code's own `auth login`, started by the app. It opens the
/// browser, waits there for the user and stores the session itself. The app never sees it:
/// it only learns whether the command ended well.
final class ClaudeLogin {
    private let process = Process()
    private let input = Pipe()   // kept open: the command waits on it while the browser works
    private var output = Data()
    private(set) var cancelled = false

    func start(done: @escaping ([String: Any]) -> Void) {
        guard let bin = locateClaude() else { done(["ok": false, "error": "no-cli"]); return }
        process.executableURL = URL(fileURLWithPath: bin)
        process.arguments = ["auth", "login"]
        process.environment = claudeEnvironment()
        process.currentDirectoryURL = workDir
        let out = Pipe()
        process.standardOutput = out
        process.standardError = out
        process.standardInput = input
        out.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if !data.isEmpty { DispatchQueue.main.async { self?.output.append(data) } }
        }
        process.terminationHandler = { [weak self] p in
            DispatchQueue.main.async {
                out.fileHandleForReading.readabilityHandler = nil
                guard let self = self else { return }
                if self.cancelled { done(["ok": false, "error": "cancelled"]); return }
                // What the command said, without the sign-in address.
                let said = String(decoding: self.output, as: UTF8.self).split(separator: "\n").filter { !$0.contains("http") }.suffix(3).joined(separator: " ")
                done(["ok": p.terminationStatus == 0, "error": p.terminationStatus == 0 ? "" : "failed", "detail": String(said.prefix(300))])
            }
        }
        do { try process.run() } catch { done(["ok": false, "error": "failed", "detail": error.localizedDescription]); return }
        // Nobody signs in after ten minutes: let go of the command.
        DispatchQueue.main.asyncAfter(deadline: .now() + 600) { [weak self] in self?.cancel() }
    }

    func cancel() {
        guard process.isRunning else { return }
        cancelled = true
        process.terminate()
    }
}

/// Invisible band along the top edge that behaves like the title bar the window hides:
/// drag to move the window (to another screen too), double-click to zoom or minimise as the
/// user set in System Settings. It leaves a gap for the page's sidebar button.
final class TitleStrip: NSView {
    static let height: CGFloat = 30
    /// Where the page draws the button that folds the sidebar, beside the traffic lights.
    static let gap: ClosedRange<CGFloat> = 80...118

    override var mouseDownCanMoveWindow: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? {
        guard let inside = superview.map({ convert(point, from: $0) }), bounds.contains(inside) else { return nil }
        return TitleStrip.gap.contains(inside.x) ? nil : self
    }

    override func mouseDown(with event: NSEvent) {
        guard let window = window else { return }
        if event.clickCount == 2 {
            switch UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") ?? "Maximize" {
            case "Minimize": window.performMiniaturize(nil)
            case "None": break
            default: window.performZoom(nil)
            }
            return
        }
        window.performDrag(with: event)
    }
}

/// One question to Claude. Text arrives in pieces through `onText`; `done` gets the whole answer.
final class ClaudeRun {
    let id: String
    private let process = Process()
    private var buffer = Data()
    private var streamed = ""
    private var final: [String: Any]?
    private var errText = ""
    private var finished = false
    private let lock = NSLock()

    init(id: String) { self.id = id }

    func start(prompt: String, system: String, model: String, onText: @escaping (String) -> Void, done: @escaping ([String: Any]) -> Void) {
        guard let bin = locateClaude() else { done(["ok": false, "error": "no-cli"]); return }
        process.executableURL = URL(fileURLWithPath: bin)
        process.arguments = ["-p", "--model", model, "--safe-mode", "--strict-mcp-config", "--tools", "", "--no-session-persistence",
                             "--system-prompt", system, "--output-format", "stream-json", "--verbose", "--include-partial-messages"]
        process.environment = claudeEnvironment()
        process.currentDirectoryURL = workDir
        let stdin = Pipe(), stdout = Pipe(), stderr = Pipe()
        process.standardInput = stdin
        process.standardOutput = stdout
        process.standardError = stderr

        stdout.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard let self, !data.isEmpty else { return }
            self.lock.lock()
            self.buffer.append(data)
            var lines: [Data] = []
            while let nl = self.buffer.firstIndex(of: 0x0A) {
                lines.append(self.buffer.subdata(in: self.buffer.startIndex..<nl))
                self.buffer.removeSubrange(self.buffer.startIndex...nl)
            }
            self.lock.unlock()
            for line in lines { self.handle(line: line, onText: onText) }
        }
        stderr.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            guard let self, !data.isEmpty else { return }
            self.lock.lock(); self.errText += String(decoding: data, as: UTF8.self); self.lock.unlock()
        }
        process.terminationHandler = { [weak self] p in
            guard let self else { return }
            stdout.fileHandleForReading.readabilityHandler = nil
            stderr.fileHandleForReading.readabilityHandler = nil
            let rest = stdout.fileHandleForReading.readDataToEndOfFile()
            self.lock.lock(); self.buffer.append(rest); let tail = self.buffer; self.buffer = Data(); self.lock.unlock()
            for line in tail.split(separator: 0x0A) { self.handle(line: Data(line), onText: onText) }
            self.lock.lock()
            let already = self.finished; self.finished = true
            let final = self.final, streamed = self.streamed, err = self.errText
            self.lock.unlock()
            if already { return }
            var reply: [String: Any]
            if let final {
                let text = (final["result"] as? String) ?? streamed
                let isError = (final["is_error"] as? Bool) ?? false
                reply = ["ok": !isError, "text": isError ? "" : text]
                if isError { reply["error"] = classify(text) ; reply["detail"] = text }
                if let usage = final["modelUsage"] as? [String: Any] { reply["models"] = Array(usage.keys) }
            } else if p.terminationReason == .uncaughtSignal {
                reply = ["ok": false, "error": "cancelled"]
            } else {
                let detail = err.isEmpty ? streamed : err
                reply = ["ok": false, "error": classify(detail), "detail": String(detail.suffix(600))]
            }
            DispatchQueue.main.async { done(reply) }
        }
        do { try process.run() } catch {
            lock.lock(); finished = true; lock.unlock()
            done(["ok": false, "error": "no-cli", "detail": error.localizedDescription]); return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            stdin.fileHandleForWriting.write(prompt.data(using: .utf8) ?? Data())
            try? stdin.fileHandleForWriting.close()
        }
        // No answer should take this long: stop it rather than leave it hanging.
        DispatchQueue.global().asyncAfter(deadline: .now() + 300) { [weak self] in self?.cancel() }
    }

    private func handle(line: Data, onText: @escaping (String) -> Void) {
        guard !line.isEmpty, let obj = try? JSONSerialization.jsonObject(with: line) as? [String: Any], let type = obj["type"] as? String else { return }
        if type == "stream_event", let event = obj["event"] as? [String: Any], let delta = event["delta"] as? [String: Any],
           delta["type"] as? String == "text_delta", let text = delta["text"] as? String {
            lock.lock(); streamed += text; let all = streamed; lock.unlock()
            DispatchQueue.main.async { onText(all) }
        } else if type == "result" {
            lock.lock(); final = obj; lock.unlock()
        }
    }

    func cancel() { if process.isRunning { process.interrupt(); DispatchQueue.global().asyncAfter(deadline: .now() + 1.5) { if self.process.isRunning { self.process.terminate() } } } }
}

/// Turns the CLI's error text into the few cases the web app explains to the user.
func classify(_ text: String) -> String {
    let t = text.lowercased()
    if t.contains("authenticate") || t.contains("auth login") || t.contains("not logged in") || t.contains("/login") || t.contains("oauth") || t.contains("sign in") { return "login" }
    if t.contains("usage limit") || t.contains("rate limit") || t.contains("limit reached") { return "limit" }
    if t.contains("model") && (t.contains("not found") || t.contains("not available") || t.contains("invalid")) { return "model" }
    return "failed"
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var runs: [String: ClaudeRun] = [:]
    private var login: ClaudeLogin?
    /// What the build on disk is made of, as last seen. A newer one is taken in without closing the app.
    private var build: [String: String] = [:]
    private var buildSeen = ""
    /// Sparkle: looks for a newer version, shows its own window and replaces the app. Off in snapshots and demos.
    private var updater: SPUStandardUpdaterController?

    /// Once the app runs from somewhere else the installer disk is no longer needed, and while it
    /// stays mounted macOS lists the copy inside it as a second app. Sparkle's own mounts are hidden.
    private func ejectInstallerDisk() {
        let own = Bundle.main.bundleURL.resolvingSymlinksInPath().path
        guard let id = Bundle.main.bundleIdentifier else { return }
        DispatchQueue.global(qos: .utility).async {
            let volumes = FileManager.default.mountedVolumeURLs(includingResourceValuesForKeys: [.volumeIsReadOnlyKey], options: [.skipHiddenVolumes]) ?? []
            for volume in volumes where volume.path.hasPrefix("/Volumes/") && !own.hasPrefix(volume.path + "/") {
                guard (try? volume.resourceValues(forKeys: [.volumeIsReadOnlyKey]))?.volumeIsReadOnly == true,
                      ["Skills.app", formerName + ".app"].contains(where: { Bundle(url: volume.appendingPathComponent($0))?.bundleIdentifier == id }) else { continue }
                try? NSWorkspace.shared.unmountAndEjectDevice(at: volume)
            }
        }
    }

    /// An update keeps the file name of the app it replaces, so the first start under the new name
    /// renames the file and opens it again. Installed by hand, the new app lands beside the old
    /// one: that copy goes to the Trash, or there would be two of them. True if it is starting again.
    private func settleName() -> Bool {
        guard !isolated, let id = Bundle.main.bundleIdentifier else { return false }
        let own = Bundle.main.bundleURL
        let new = own.deletingLastPathComponent().appendingPathComponent("Skills.app")
        let former = own.deletingLastPathComponent().appendingPathComponent(formerName + ".app")
        if own.lastPathComponent == former.lastPathComponent {
            guard !fm.fileExists(atPath: new.path), (try? fm.moveItem(at: own, to: new)) != nil else { return false }
            reopen(new.path)
            return true
        }
        let running = NSRunningApplication.runningApplications(withBundleIdentifier: id).contains { $0.bundleURL?.lastPathComponent == former.lastPathComponent }
        if own.lastPathComponent == new.lastPathComponent, !running, Bundle(url: former)?.bundleIdentifier == id { try? fm.trashItem(at: former, resultingItemURL: nil) }
        return false
    }

    /// Closes the app and opens the copy at `path`.
    private func reopen(_ path: String) {
        let task = Process()
        task.executableURL = URL(fileURLWithPath: "/bin/sh")
        task.arguments = ["-c", "sleep 0.6; /usr/bin/open \"$0\"", path]
        try? task.run()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { NSApp.terminate(nil) }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        if settleName() { return }
        buildMenu()
        ejectInstallerDisk()

        let config = WKWebViewConfiguration()
        // Claude's work goes on with the window hidden or the screen locked: the page is not put to sleep.
        for key in ["hiddenPageDOMTimerThrottlingEnabled", "pageVisibilityBasedProcessSuppressionEnabled"] {
            let setter = "_set" + key.prefix(1).uppercased() + key.dropFirst() + ":"
            if config.preferences.responds(to: NSSelectorFromString(setter)) { config.preferences.setValue(false, forKey: key) }
        }
        if argument("--snapshot") != nil {
            // Pictures for the docs are taken without anyone looking: frames are not drawn then, so drawing is driven by a timer.
            config.userContentController.addUserScript(WKUserScript(source: "window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "native")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        if #available(macOS 13.3, *) { webView.isInspectable = true }

        // Pictures are light unless asked for; the app itself follows the system.
        if argument("--snapshot") != nil { NSApp.appearance = NSAppearance(named: argument("--appearance") == "dark" ? .darkAqua : .aqua) }
        var size = NSSize(width: 1240, height: 820)
        if let s = argument("--size")?.split(separator: "x").compactMap({ Double($0) }), s.count == 2 { size = NSSize(width: s[0], height: s[1]) }
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Skills"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 860, height: 560)
        // The same grounds as --bg in app.css, so nothing flashes white before the page is drawn.
        window.backgroundColor = NSColor(name: nil) { look in
            look.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? NSColor(srgbRed: 33 / 255, green: 33 / 255, blue: 33 / 255, alpha: 1) : .white
        }
        if webView.responds(to: NSSelectorFromString("_setDrawsBackground:")) { webView.setValue(false, forKey: "drawsBackground") }
        window.isReleasedWhenClosed = false
        window.collectionBehavior.insert(.fullScreenPrimary)
        // The page fills the whole window, title bar included, so a web view alone would swallow
        // every drag. A thin native strip on top gives back what the hidden title bar did.
        let content = NSView(frame: NSRect(origin: .zero, size: size))
        webView.frame = content.bounds
        webView.autoresizingMask = [.width, .height]
        content.addSubview(webView)
        let strip = TitleStrip(frame: NSRect(x: 0, y: content.bounds.height - TitleStrip.height, width: content.bounds.width, height: TitleStrip.height))
        strip.autoresizingMask = [.width, .minYMargin]
        content.addSubview(strip)
        window.contentView = content
        // In full screen there is no window to move: the strip steps aside so clicks reach the page.
        NotificationCenter.default.addObserver(forName: NSWindow.willEnterFullScreenNotification, object: window, queue: .main) { _ in strip.isHidden = true }
        NotificationCenter.default.addObserver(forName: NSWindow.didExitFullScreenNotification, object: window, queue: .main) { _ in strip.isHidden = false }
        window.center()
        if argument("--snapshot") == nil { window.setFrameAutosaveName("Skills.main") }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        webView.loadFileURL(webDir.appendingPathComponent("index.html"), allowingReadAccessTo: webDir)
        if let out = argument("--snapshot") { scheduleSnapshot(to: out) }
        else {
            build = readBuild() ?? [:]
            Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { [weak self] _ in self?.checkBuild() }
            if ProcessInfo.processInfo.environment["SKILLS_HOME"] == nil {
                // Sparkle checks once a day on its own (Info.plist); this adds a quiet check at every launch.
                let controller = SPUStandardUpdaterController(startingUpdater: true, updaterDelegate: nil, userDriverDelegate: nil)
                updater = controller
                DispatchQueue.main.asyncAfter(deadline: .now() + 3) { if controller.updater.automaticallyChecksForUpdates { controller.updater.checkForUpdatesInBackground() } }
            }
        }
    }

    private func readBuild() -> [String: String]? {
        guard let dir = Bundle.main.resourcePath, let data = fm.contents(atPath: dir + "/build.json") else { return nil }
        return try? JSONSerialization.jsonObject(with: data) as? [String: String]
    }

    /// A new version was installed over this one. The app never closes itself: if only the
    /// interface changed it is loaded again in place; if the program changed, the interface
    /// offers to restart and the user decides when.
    private func checkBuild() {
        guard let now = readBuild(), !build.isEmpty, now != build else { buildSeen = ""; return }
        // Seen twice in a row: the copy of the new version has finished.
        let mark = (now["web"] ?? "") + (now["bin"] ?? "")
        guard buildSeen == mark else { buildSeen = mark; return }
        let program = now["bin"] != build["bin"]
        build = now
        buildSeen = ""
        NSLog("new build on disk: %@", program ? "program changed, offering a restart" : "interface changed, loading it again")
        send(["type": "update", "program": program])
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) { runs.values.forEach { $0.cancel() } }
    func applicationDidBecomeActive(_ notification: Notification) { send(["type": "app-active"]) }

    // MARK: Web → native

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else {
            replyHandler(nil, "bad message"); return
        }
        func background(_ work: @escaping () -> Any?) {
            DispatchQueue.global(qos: .userInitiated).async {
                let result = work()
                DispatchQueue.main.async { replyHandler(result, nil) }
            }
        }
        switch cmd {
        case "state.load":
            replyHandler((try? String(contentsOf: stateURL, encoding: .utf8)) ?? "", nil)

        case "state.save":
            guard let json = body["json"] as? String else { replyHandler(nil, "missing json"); return }
            do { try json.write(to: stateURL, atomically: true, encoding: .utf8); replyHandler(true, nil) }
            catch { replyHandler(nil, error.localizedDescription) }

        case "cache.load":
            background {
                var all: [String: String] = [:]
                for name in (try? fm.contentsOfDirectory(atPath: cacheDir.path)) ?? [] where name.hasSuffix(".json") {
                    if let text = try? String(contentsOf: cacheDir.appendingPathComponent(name), encoding: .utf8) { all[String(name.dropLast(5))] = text }
                }
                return all
            }

        case "cache.save":
            guard let key = body["key"] as? String, let json = body["json"] as? String,
                  key.range(of: "^[A-Za-z0-9_-]{1,80}$", options: .regularExpression) != nil else { replyHandler(nil, "bad key"); return }
            do { try json.write(to: cacheDir.appendingPathComponent(key + ".json"), atomically: true, encoding: .utf8); replyHandler(true, nil) }
            catch { replyHandler(nil, error.localizedDescription) }

        case "cache.clear":
            for name in (try? fm.contentsOfDirectory(atPath: cacheDir.path)) ?? [] where name.hasSuffix(".json") {
                try? fm.removeItem(at: cacheDir.appendingPathComponent(name))
            }
            replyHandler(true, nil)

        case "folder.pick":
            let panel = NSOpenPanel()
            panel.canChooseDirectories = true
            panel.canChooseFiles = false
            panel.allowsMultipleSelection = false
            panel.canCreateDirectories = true
            panel.prompt = body["prompt"] as? String ?? "Elegir"
            panel.message = body["message"] as? String ?? "Elige la carpeta donde guardas tus skills"
            panel.beginSheetModal(for: window) { response in
                replyHandler(response == .OK ? (panel.url?.path ?? NSNull()) as Any : NSNull(), nil)
            }

        case "fs.tree":
            let root = body["root"] as? String ?? ""
            let depth = body["depth"] as? Int ?? 5
            guard isReadable(root) else { replyHandler(nil, "Carpeta fuera de las que has añadido."); return }
            background { tree(root: root, depth: depth) }

        case "fs.read":
            let paths = body["paths"] as? [String] ?? []
            let cap = min(body["cap"] as? Int ?? 200_000, 400_000)
            background {
                var out: [String: String] = [:]
                for path in paths where isReadable(path) {
                    if let text = readText(URL(fileURLWithPath: expand(path)), cap: cap) { out[path] = text }
                }
                return out
            }

        case "tasks.schedule":
            background { taskSchedule() }

        case "tasks.cloud":
            background { cloudTasks() }

        case "folders.suggest":
            background { suggestedFolders() }

        case "skill.archive":
            // Copies an installed skill into the user's own folder. Never moves, never overwrites.
            // Only inside a repository the user gave write permission for.
            guard let from = body["from"] as? String, let to = body["to"] as? String, isReadable(from) else {
                replyHandler(nil, "No se puede leer ese skill."); return
            }
            let wanted = URL(fileURLWithPath: expand(to)).standardizedFileURL.path
            guard writableFolders().contains(where: { wanted.hasPrefix($0 + "/") }) else {
                replyHandler(nil, "No has dado permiso para escribir en esa carpeta."); return
            }
            let source = URL(fileURLWithPath: expand(from)).resolvingSymlinksInPath()
            let target = URL(fileURLWithPath: wanted)
            if fm.fileExists(atPath: target.path) { replyHandler(nil, "Ya existe una carpeta con ese nombre en el destino."); return }
            do {
                try fm.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
                try fm.copyItem(at: source, to: target)
                // The record is the skill, not its tooling: drop environments and caches from the new copy.
                if let walker = fm.enumerator(at: target, includingPropertiesForKeys: nil) {
                    var junk: [URL] = []
                    for case let url as URL in walker where skippedNames.contains(url.lastPathComponent) {
                        junk.append(url); walker.skipDescendants()
                    }
                    for url in junk { try? fm.removeItem(at: url) }
                }
                if body["reveal"] as? Bool ?? false { NSWorkspace.shared.activateFileViewerSelecting([target]) }
                replyHandler(target.path, nil)
            } catch { replyHandler(nil, error.localizedDescription) }

        case "file.reveal":
            if let path = body["path"] as? String {
                NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: expand(path))])
            }
            replyHandler(true, nil)

        case "url.open":
            if let s = body["url"] as? String, let url = URL(string: s), ["https", "http", "claude"].contains(url.scheme ?? "") {
                NSWorkspace.shared.open(url)
            }
            replyHandler(true, nil)

        case "app.open":
            // Brings one of the assistants' own apps to the front (to see a scheduled task, for instance).
            let ids = ["claude": "com.anthropic.claudefordesktop", "chatgpt": "com.openai.chat"]
            if let name = body["name"] as? String, let id = ids[name], let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: id) {
                NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration(), completionHandler: nil)
                replyHandler(true, nil)
            } else { replyHandler(false, nil) }

        case "app.info":
            let info = Bundle.main.infoDictionary ?? [:]
            replyHandler(["version": info["CFBundleShortVersionString"] as? String ?? "", "statePath": stateURL.path, "cachePath": cacheDir.path, "home": dataHome, "autoUpdate": updater?.updater.automaticallyChecksForUpdates ?? false, "canUpdate": updater != nil], nil)

        case "update.auto":
            // The switch in Ajustes: Sparkle keeps the choice (SUEnableAutomaticChecks in the user's defaults).
            if let on = body["on"] as? Bool { updater?.updater.automaticallyChecksForUpdates = on }
            replyHandler(updater?.updater.automaticallyChecksForUpdates ?? false, nil)

        case "update.check":
            // «Buscar actualizaciones» in Ajustes: Sparkle answers in its own window.
            checkForUpdates()
            replyHandler(updater != nil, nil)

        case "clipboard.write":
            NSPasteboard.general.clearContents()
            NSPasteboard.general.setString(body["text"] as? String ?? "", forType: .string)
            replyHandler(true, nil)

        case "claude.status":
            background {
                guard let bin = locateClaude() else { return ["installed": false] }
                var result: [String: Any] = ["installed": true, "path": bin]
                if let status = runClaude(["auth", "status"]), let start = status.out.firstIndex(of: "{"),
                   let json = try? JSONSerialization.jsonObject(with: Data(status.out[start...].utf8)) as? [String: Any] {
                    // Only what the app needs to explain itself: never the email or the organisation.
                    result["loggedIn"] = json["loggedIn"] as? Bool ?? false
                    result["method"] = json["authMethod"] as? String ?? ""
                    result["plan"] = json["subscriptionType"] as? String ?? ""
                }
                return result
            }

        case "claude.login":
            // Signing in happens in Claude Code itself. Normally out of sight (the browser is all
            // the user sees); in the Terminal only when asked, as a way out if that fails.
            if body["terminal"] as? Bool != true {
                login?.cancel()
                let attempt = ClaudeLogin()
                login = attempt
                attempt.start { [weak self] reply in
                    if self?.login === attempt { self?.login = nil }
                    replyHandler(reply, nil)
                }
                return
            }
            let script = supportDir.appendingPathComponent("Conectar con Claude.command")
            let text = "#!/bin/zsh -il\nclear\necho 'Skills · inicio de sesión en Claude'\necho\nclaude auth login\necho\necho 'Listo. Ya puedes cerrar esta ventana y volver a Skills.'\n"
            do {
                try text.write(to: script, atomically: true, encoding: .utf8)
                try fm.setAttributes([.posixPermissions: 0o755], ofItemAtPath: script.path)
                NSWorkspace.shared.open(script)
                replyHandler(true, nil)
            } catch { replyHandler(nil, error.localizedDescription) }

        case "claude.login.cancel":
            login?.cancel()
            replyHandler(true, nil)

        case "claude.run":
            guard let id = body["id"] as? String, let prompt = body["prompt"] as? String else { replyHandler(nil, "missing prompt"); return }
            let run = ClaudeRun(id: id)
            runs[id] = run
            run.start(prompt: prompt, system: body["system"] as? String ?? "", model: body["model"] as? String ?? "claude-sonnet-5-5",
                      onText: { [weak self] text in self?.send(["type": "claude-text", "id": id, "text": text]) },
                      done: { [weak self] reply in self?.runs[id] = nil; replyHandler(reply, nil) })

        case "claude.cancel.all":
            runs.values.forEach { $0.cancel() }
            replyHandler(true, nil)

        case "app.reload":
            NSLog("interface loaded again")
            webView.reload()
            replyHandler(true, nil)

        case "app.restart":
            // Asked for by the user, from the «new version» notice.
            reopen(Bundle.main.bundlePath)
            replyHandler(true, nil)

        case "claude.cancel":
            if let id = body["id"] as? String { runs[id]?.cancel() }
            replyHandler(true, nil)

        default:
            replyHandler(nil, "unknown command: \(cmd)")
        }
    }

    // MARK: Native → web

    private func send(_ message: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: message), let json = String(data: data, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.ASNative && window.ASNative.emit(\(json))", completionHandler: nil)
    }

    // Links never navigate the app away from its own page.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, url.isFileURL, url.path.hasPrefix(webDir.path) { decisionHandler(.allow); return }
        if action.navigationType == .linkActivated, let url = action.request.url, ["https", "http"].contains(url.scheme ?? "") {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    // MARK: Menu

    private func buildMenu() {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let item = NSMenuItem(); let menu = NSMenu(title: title)
            items.forEach { menu.addItem($0) }
            item.submenu = menu; main.addItem(item)
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ mods: NSEvent.ModifierFlags = [.command]) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key); i.keyEquivalentModifierMask = mods; return i
        }
        add("Skills", [
            item("Acerca de Skills", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            item("Versión \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")", nil),
            item("Buscar actualizaciones…", #selector(checkForUpdates)),
            .separator(),
            item("Ajustes…", #selector(openSettings), ","),
            .separator(),
            item("Ocultar Skills", #selector(NSApplication.hide(_:)), "h"),
            item("Ocultar otros", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(),
            item("Salir de Skills", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add("Archivo", [
            item("Buscar", #selector(focusSearch), "f"),
            item("Volver a leer las carpetas", #selector(refresh), "r"),
            .separator(),
            item("Cerrar ventana", #selector(NSWindow.performClose(_:)), "w"),
        ])
        add("Edición", [
            item("Deshacer", Selector(("undo:")), "z"),
            item("Rehacer", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("Cortar", #selector(NSText.cut(_:)), "x"),
            item("Copiar", #selector(NSText.copy(_:)), "c"),
            item("Pegar", #selector(NSText.paste(_:)), "v"),
            item("Seleccionar todo", #selector(NSText.selectAll(_:)), "a"),
        ])
        add("Visualización", [
            item("Pantalla completa", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        add("Ventana", [
            item("Minimizar", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
        ])
        NSApp.mainMenu = main
    }

    @objc private func openSettings() { send(["type": "menu", "action": "settings"]) }
    @objc private func focusSearch() { send(["type": "menu", "action": "search"]) }
    @objc private func refresh() { send(["type": "menu", "action": "refresh"]) }
    @objc private func checkForUpdates() { updater?.checkForUpdates(nil) }

    // MARK: Snapshot (development)

    private func scheduleSnapshot(to path: String) {
        let delay = Double(argument("--delay") ?? "") ?? 2.5
        let js = argument("--eval")
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.2) {
            if let js { self.webView.evaluateJavaScript(js) { _, error in if let error { print("eval error: \(error)") } } }
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
                self.webView.evaluateJavaScript("JSON.stringify(window.__out === undefined ? null : window.__out)") { out, _ in
                    if let out = out as? String, out != "null" { print("out: \(out)") }
                }
                self.webView.takeSnapshot(with: nil) { image, error in
                    if let tiff = image?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                       let png = rep.representation(using: .png, properties: [:]) {
                        try? png.write(to: URL(fileURLWithPath: path))
                        print("snapshot: \(path)")
                    } else {
                        print("snapshot failed: \(String(describing: error))")
                    }
                    NSApp.terminate(nil)
                }
            }
        }
    }
}

// macOS 26 puts icons on some menu items by itself and indents the rest: menus are text only.
UserDefaults.standard.register(defaults: ["NSMenuEnableActionImages": false])
let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
