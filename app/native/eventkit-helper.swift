import CoreGraphics
import EventKit
import Foundation

func fail(_ message: String) -> Never {
    emit(["error": message])
    exit(1)
}

func emit(_ value: Any) {
    guard let data = try? JSONSerialization.data(withJSONObject: value) else {
        fail("Could not encode JSON")
    }
    print(String(decoding: data, as: UTF8.self))
}

func access() -> String {
    switch EKEventStore.authorizationStatus(for: .event) {
    case .notDetermined: return "notDetermined"
    case .fullAccess: return "fullAccess"
    case .denied: return "denied"
    case .restricted: return "restricted"
    case .writeOnly: return "writeOnly"
    @unknown default: return "restricted"
    }
}

func requireAccess() {
    guard access() == "fullAccess" else { fail("Full Calendar access is required") }
}

func calendarType(_ type: EKCalendarType) -> String {
    switch type {
    case .local: return "local"
    case .calDAV: return "calDAV"
    case .exchange: return "exchange"
    case .subscription: return "subscription"
    case .birthday: return "birthday"
    @unknown default: return "local"
    }
}

func hexColor(_ color: CGColor?) -> String {
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
          let components = color?.converted(to: space, intent: .defaultIntent, options: nil)?.components
    else { return "#000000" }

    let rgb = components.prefix(3).map { Int((min(max($0, 0), 1) * 255).rounded()) }
    return String(format: "#%02x%02x%02x", rgb[0], rgb[1], rgb[2])
}

struct Occurrence: Hashable {
    let calendarId: String
    let eventId: String
    let start: Date
}

func events(_ args: [String]) {
    var options: [String: String] = [:]
    let keys = ["--from", "--to", "--ids"]
    guard args.count == keys.count * 2 else { fail("Expected --from, --to and --ids") }
    for index in stride(from: 0, to: args.count, by: 2) {
        let key = args[index]
        let value = args[index + 1]
        guard keys.contains(key), options[key] == nil, !value.hasPrefix("--") else {
            fail("Invalid option: \(key)")
        }
        options[key] = value
    }

    let iso = ISO8601DateFormatter()
    let fractional = ISO8601DateFormatter()
    fractional.formatOptions.insert(.withFractionalSeconds)
    func parse(_ value: String) -> Date? {
        iso.date(from: value) ?? fractional.date(from: value)
    }

    guard let from = parse(options["--from"] ?? ""),
          let to = parse(options["--to"] ?? ""), from < to else {
        fail("Expected ISO-8601 --from and --to dates in increasing order")
    }
    let ids = options["--ids"] ?? ""
    let selected = Set(ids.split(separator: ",", omittingEmptySubsequences: false).map(String.init))
    guard ids.isEmpty || !selected.contains("") else { fail("Invalid --ids list") }
    requireAccess()

    let store = EKEventStore()
    let calendars = store.calendars(for: .event).filter { selected.contains($0.calendarIdentifier) }
    guard !calendars.isEmpty else { emit([]); return }

    let days = DateFormatter()
    days.locale = Locale(identifier: "en_US_POSIX")
    days.calendar = Calendar(identifier: .gregorian)
    days.dateFormat = "yyyy-MM-dd"

    let months = Calendar(identifier: .gregorian)
    var eventDays = months
    var start = from
    var seen = Set<Occurrence>()
    var results: [[String: Any]] = []
    while start < to {
        guard let nextMonth = months.dateInterval(of: .month, for: start)?.end, nextMonth > start else {
            fail("Could not calculate the next calendar month")
        }
        let end = min(nextMonth, to)
        let predicate = store.predicateForEvents(withStart: start, end: end, calendars: calendars)
        for event in store.events(matching: predicate) {
            let occurrence = Occurrence(
                calendarId: event.calendar.calendarIdentifier,
                eventId: event.eventIdentifier ?? "",
                start: event.startDate
            )
            guard seen.insert(occurrence).inserted else { continue }
            var eventEnd: Date = event.endDate
            if event.isAllDay {
                eventDays.timeZone = event.timeZone ?? .current
                days.timeZone = eventDays.timeZone
                let midnight = eventDays.startOfDay(for: eventEnd)
                if eventEnd != midnight {
                    guard let nextDay = eventDays.date(byAdding: .day, value: 1, to: midnight) else {
                        fail("Could not calculate the exclusive all-day end")
                    }
                    eventEnd = nextDay
                }
            }
            results.append([
                "calendarId": occurrence.calendarId,
                "eventId": occurrence.eventId,
                "title": event.title ?? "",
                "start": event.isAllDay ? days.string(from: event.startDate) : iso.string(from: event.startDate),
                "end": event.isAllDay ? days.string(from: eventEnd) : iso.string(from: eventEnd),
                "allDay": event.isAllDay,
                "location": event.location ?? "",
                "notes": event.notes ?? "",
                "url": event.url?.absoluteString ?? "",
                "organizer": event.organizer?.name ?? "",
                "declined": event.attendees?.contains { $0.isCurrentUser && $0.participantStatus == .declined } ?? false,
            ])
        }
        start = end
    }
    emit(results)
}

let args = Array(CommandLine.arguments.dropFirst())
guard let command = args.first else { fail("Expected a subcommand") }
guard command == "events" || args.count == 1 else { fail("Unexpected arguments") }

switch command {
case "status":
    emit(["access": access()])
case "request":
    let store = EKEventStore()
    let done = DispatchSemaphore(value: 0)
    var requestError: Error?
    store.requestFullAccessToEvents { _, error in
        requestError = error
        done.signal()
    }
    done.wait()
    if let error = requestError { fail(error.localizedDescription) }
    emit(["access": access()])
case "calendars":
    requireAccess()
    let store = EKEventStore()
    emit(store.calendars(for: .event).map { calendar -> [String: String] in
        [
            "id": calendar.calendarIdentifier,
            "name": calendar.title,
            "color": hexColor(calendar.cgColor),
            "account": calendar.source.title,
            "type": calendarType(calendar.type),
        ]
    })
case "events":
    events(Array(args.dropFirst()))
case "watch":
    let store = EKEventStore()
    let observer = NotificationCenter.default.addObserver(
        forName: .EKEventStoreChanged, object: store, queue: .main
    ) { _ in
        print("changed")
        fflush(stdout)
    }
    RunLoop.main.add(Port(), forMode: .default)
    withExtendedLifetime((store, observer)) {
        RunLoop.main.run()
    }
default:
    fail("Unknown subcommand: \(command)")
}
