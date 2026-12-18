import UIKit
import StoreKit
import Capacitor

// Firebase owns membership. StoreKit supplies the signed evidence and retries unfinished
// transactions across launches. Never mark a transaction finished on local verification alone.
@objc(PremiumPlugin)
final class PremiumPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "PremiumPlugin"
    let jsName = "ApplePremium"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "products", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "transactions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sandboxRefund", returnType: CAPPluginReturnPromise)
    ]

    private static let monthly = "com.jaredkrosser.tictacchaos.premium.monthly"
    private static let lifetime = "com.jaredkrosser.tictacchaos.premium.lifetime"
    private static let ids = [monthly, lifetime]

    private struct Delivery {
        let transaction: Transaction
        let signed: String
        // Distinct acknowledgements even if a refund arrives for the same transaction ID.
        let receipt = UUID().uuidString

        var payload: [String: String] {
            ["signedTransaction": signed, "receipt": receipt,
             "appAccountToken": transaction.appAccountToken?.uuidString ?? ""]
        }
    }

    private var updates: Task<Void, Never>?
    @MainActor private var pending = [UInt64: Delivery]()
    @MainActor private var offers = [String: Product]()
    @MainActor private var purchasing = false

    override func load() {
        updates = Task { @MainActor [weak self] in
            for await result in Transaction.updates {
                guard let self = self else { return }
                if self.remember(result) != nil {
                    self.notifyListeners("changed", data: [:])
                }
            }
        }
    }

    deinit { updates?.cancel() }

    @MainActor private func remember(_ result: VerificationResult<Transaction>) -> Delivery? {
        guard case let .verified(tx) = result, Self.ids.contains(tx.productID) else { return nil }
        if let old = pending[tx.id], old.signed == result.jwsRepresentation { return old }
        let item = Delivery(transaction: tx, signed: result.jwsRepresentation)
        pending[tx.id] = item
        return item
    }

    // Purchase the actual product shown, with its storefront's localized price. A misconfigured
    // duration or product type must never result in a different purchase than the card describes.
    @objc func products(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                guard AppStore.canMakePayments else { return call.reject("Purchases disabled", "disabled") }
                let products = try await Product.products(for: Self.ids)
                var prices = [String: String]()
                offers.removeAll()
                for product in products {
                    if product.id == Self.monthly, product.type == .autoRenewable,
                       let period = product.subscription?.subscriptionPeriod, period.unit == .month, period.value == 1 {
                        prices["monthly"] = product.displayPrice
                    } else if product.id == Self.lifetime, product.type == .nonConsumable {
                        prices["lifetime"] = product.displayPrice
                    } else { continue }
                    offers[product.id] = product
                }
                call.resolve(["prices": prices])
            } catch { call.reject("Cannot load products") }
        }
    }

    @objc func purchase(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard !purchasing, AppStore.canMakePayments,
                  let product = offers[call.getString("productID") ?? ""],
                  let token = UUID(uuidString: call.getString("appAccountToken") ?? "") else {
                return call.reject("Cannot purchase")
            }
            purchasing = true
            defer { purchasing = false }
            // Do not charge this Apple account twice, including across game accounts.
            for await result in Transaction.currentEntitlements {
                guard case let .verified(tx) = result else { return call.reject("Unverified purchase", "unverified") }
                if Self.ids.contains(tx.productID) {
                    return call.resolve(["status": "owned"])
                }
            }
            do {
                switch try await product.purchase(options: [.appAccountToken(token)]) {
                case .success(let result):
                    guard let item = remember(result) else { return call.reject("Unverified purchase", "unverified") }
                    call.resolve(["status": "purchased", "transaction": item.payload])
                case .userCancelled: call.resolve(["status": "cancelled"])
                case .pending: call.resolve(["status": "pending"])
                @unknown default: call.reject("Unknown purchase result")
                }
            } catch StoreKitError.userCancelled { call.resolve(["status": "cancelled"]) }
            catch { call.reject("Purchase failed") }
        }
    }

    @objc func transactions(_ call: CAPPluginCall) {
        Task { @MainActor in
            if call.getBool("restore") == true {
                // Only a tap on Restore Purchases may trigger the Apple sign-in sheet.
                do { try await AppStore.sync() }
                catch StoreKitError.userCancelled { return call.reject("Restore cancelled", "cancelled") }
                catch { return call.reject("Restore failed") }
            }
            for await result in Transaction.unfinished { _ = remember(result) }
            var current = [UInt64: Delivery]()
            var unverified = false
            for await result in Transaction.currentEntitlements {
                guard case let .verified(tx) = result else { unverified = true; continue }
                guard Self.ids.contains(tx.productID) else { continue }
                current[tx.id] = Delivery(transaction: tx, signed: result.jwsRepresentation)
            }
            // The server may need to reconcile a previously finished purchase after reinstall.
            // Only unfinished transactions and live updates have a receipt that can be finished.
            var items = pending.values.map { $0.payload }
            for (id, item) in current where pending[id] == nil {
                var payload = item.payload
                payload.removeValue(forKey: "receipt")
                items.append(payload)
            }
            call.resolve(["transactions": items, "unverified": unverified])
        }
    }

    @objc func finish(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let key = call.getString("receipt"), let item = pending.values.first(where: { $0.receipt == key })
            else { return call.resolve() }
            await item.transaction.finish()
            if pending[item.transaction.id]?.receipt == key { pending.removeValue(forKey: item.transaction.id) }
            call.resolve()
        }
    }

    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = bridge?.viewController?.view.window?.windowScene else { return call.reject("No scene") }
            do { try await AppStore.showManageSubscriptions(in: scene); call.resolve() }
            catch { call.reject("Cannot manage subscriptions") }
        }
    }

    // Only an explicit tap can present Apple's test sheet. Require both a staging build
    // and a verified Sandbox transaction, even if a different Apple account is in use.
    @objc func sandboxRefund(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let url = Bundle.main.url(forResource: "GoogleService-Info", withExtension: "plist"),
                  let config = NSDictionary(contentsOf: url), config["PROJECT_ID"] as? String == "tic-tac-chaos-staging",
                  let token = UUID(uuidString: call.getString("appAccountToken") ?? ""),
                  let productID = call.getString("productID"), Self.ids.contains(productID),
                  let scene = bridge?.viewController?.view.window?.windowScene else {
                return call.reject("Sandbox unavailable")
            }
            for await result in Transaction.currentEntitlements {
                guard case let .verified(tx) = result, tx.productID == productID,
                      tx.appAccountToken == token, tx.revocationDate == nil else { continue }
                if #available(iOS 16.0, *) {
                    guard tx.environment == .sandbox else { continue }
                } else {
                    // iOS 15 has no typed environment. Require the exact signed field.
                    guard let payload = try? JSONSerialization.jsonObject(with: tx.jsonRepresentation) as? [String: Any],
                          payload["environment"] as? String == "Sandbox" else { continue }
                }
                do {
                    let status = try await tx.beginRefundRequest(in: scene)
                    call.resolve(["status": status == .success ? "submitted" : "cancelled"])
                } catch { call.reject("Sandbox refund unavailable") }
                return
            }
            call.reject("No matching sandbox purchase")
        }
    }
}
