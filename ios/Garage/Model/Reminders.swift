import Foundation
import GarageCore
import UserNotifications

/// Local notifications for what wants doing, and the count on the app icon.
@MainActor
enum Reminders {
    static func askPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    /// Schedules the reminders again from the garage as it is now, and sets the badge.
    static func refresh(_ store: Store) {
        let prefs = Prefs.shared
        let center = UNUserNotificationCenter.current()
        let today = store.today
        let cars = store.cars
        var badge = 0
        var requests: [UNNotificationRequest] = []
        for car in cars {
            let signals = mileageSignals(car: car, readings: store.readings(of: car.id), services: store.services(of: car.id), today: today)
            if signals.needsAttention { badge += 1 }
            guard prefs.reminders else { continue }
            if let last = sortReadings(store.readings(of: car.id)).last {
                let due = Day.adding(days: Mileage.readingEveryDays, to: last.date)
                requests.append(request(id: "reading-\(car.id)", on: max(due, Day.adding(days: 1, to: today)),
                                        title: String(localized: "Time to log the mileage"),
                                        body: String(localized: "\(car.title): the last reading is a month old.")))
            }
            if let planBy = signals.outlook?.planBy {
                let notifyOn = max(Day.adding(days: -14, to: planBy), Day.adding(days: 1, to: today))
                requests.append(request(id: "service-\(car.id)", on: notifyOn, title: String(localized: "Service coming up"),
                                        body: String(localized: "\(car.title): plan the service by \(store.fmt.day(planBy)).")))
            }
        }
        if prefs.reminders {
            let spending = Spending(mods: [], costs: store.data.costs, recurring: store.data.recurring)
            for payment in upcoming(spending, today: today, until: Day.adding(days: 60, to: today)).prefix(30) {
                let car = store.car(payment.recurring.car)?.title ?? ""
                requests.append(request(id: "payment-\(payment.id)", on: Day.adding(days: -1, to: payment.due),
                                        title: String(localized: "\(payment.recurring.type.text) due tomorrow"),
                                        body: "\(store.fmt.money(payment.recurring.amount)) · \(car)"))
            }
        }
        center.removeAllPendingNotificationRequests()
        for r in requests.prefix(60) { center.add(r) }
        center.setBadgeCount(prefs.badge ? badge : 0)
    }

    private static func request(id: String, on day: String, title: String, body: String) -> UNNotificationRequest {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default
        var when = DateComponents()
        let p = Day.parts(day)
        (when.year, when.month, when.day, when.hour) = (p.year, p.month, p.day, 9)
        return UNNotificationRequest(identifier: id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false))
    }
}
